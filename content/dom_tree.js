/**
 * Левая сворачиваемая панель дерева DOM-элементов (аналог вкладки Elements/Inspector в DevTools).
 * Показывает чистую структуру тег + #id + .class (без inline-стилей и служебных тегов),
 * подсвечивает блоки на странице при наведении и позволяет выбирать перекрытые контейнеры
 * вроде <main>, <section>, <header> в один клик.
 */

(function () {
  if (window.__UIAnnotatorDomTree) return;

  const IGNORED_TAGS = new Set(['script', 'style', 'noscript', 'template', 'link', 'meta']);
  const IGNORED_IDS = new Set(['__agent-ui-annotator-host', '__agent_ui_feedback']);

  const TREE_CSS = `
    .dt-toggle-chip {
      position: fixed;
      top: 16px;
      left: 16px;
      z-index: 2147483645;
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 10px;
      border-radius: 8px;
      background: var(--ua-dock-bg, rgba(15, 23, 42, 0.94));
      color: var(--ua-text-strong, #f8fafc);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.25));
      box-shadow: var(--ua-shadow, 0 10px 28px rgba(0, 0, 0, 0.45));
      backdrop-filter: blur(8px);
      font: 700 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
      cursor: pointer;
      user-select: none;
    }
    .dt-toggle-chip:hover {
      border-color: var(--ua-accent, #38bdf8);
      color: var(--ua-accent, #38bdf8);
    }

    .dt-panel {
      position: fixed;
      top: 16px;
      left: 16px;
      width: 268px;
      max-height: calc(100vh - 80px);
      display: flex;
      flex-direction: column;
      background: var(--ua-panel-bg, #0f172a);
      color: var(--ua-text, #e2e8f0);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.28));
      border-radius: 12px;
      box-shadow: var(--ua-shadow, 0 18px 48px rgba(0, 0, 0, 0.55));
      pointer-events: auto;
      z-index: 2147483645;
      overflow: hidden;
      font-size: 11px;
    }
    .dt-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 9px;
      background: var(--ua-header-bg, #1e293b);
      border-bottom: 1px solid var(--ua-border-soft, rgba(148, 163, 184, 0.16));
      flex-shrink: 0;
      cursor: move;
      user-select: none;
    }
    .dt-title {
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--ua-text-strong, #f8fafc);
    }
    .dt-search-wrap {
      padding: 6px 8px;
      background: var(--ua-nav-bg, #162032);
      border-bottom: 1px solid var(--ua-border-soft, rgba(148, 163, 184, 0.14));
      display: flex;
      gap: 4px;
      flex-shrink: 0;
    }
    .dt-search {
      flex: 1;
      min-width: 0;
      background: var(--ua-input-bg, #0f172a);
      color: var(--ua-text-strong, #f8fafc);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.28));
      border-radius: 6px;
      padding: 3px 7px;
      font: 500 11px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
      outline: none;
    }
    .dt-search:focus { border-color: var(--ua-accent, #38bdf8); }
    .dt-body {
      flex: 1;
      min-height: 0;
      overflow: auto;
      padding: 5px 4px;
      font: 500 11px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .dt-body::-webkit-scrollbar { width: 6px; height: 6px; }
    .dt-body::-webkit-scrollbar-thumb { background: var(--ua-scroll, #334155); border-radius: 3px; }
    .dt-row {
      display: flex;
      align-items: center;
      gap: 3px;
      padding: 2px 5px;
      border-radius: 5px;
      cursor: pointer;
      white-space: nowrap;
      user-select: none;
      border: 1px solid transparent;
    }
    .dt-row:hover {
      background: var(--ua-surface-hover, #334155);
    }
    .dt-row.selected {
      background: var(--ua-accent-soft, rgba(2, 132, 199, 0.2));
      border-color: var(--ua-accent, #38bdf8);
    }
    .dt-caret {
      width: 13px;
      height: 16px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border: none;
      background: transparent;
      color: var(--ua-muted, #94a3b8);
      padding: 0;
      font-size: 9px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .dt-caret:hover { color: var(--ua-text-strong, #f8fafc); }
    .dt-caret.empty { pointer-events: none; opacity: 0; }
    .dt-label {
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
      flex: 1;
    }
    .dt-tag { color: var(--ua-accent, #38bdf8); font-weight: 600; }
    .dt-id { color: var(--ua-changed, #4ade80); }
    .dt-cls { color: var(--ua-selector, #93c5fd); }
    .dt-layout-badge {
      font-size: 9px;
      font-weight: 700;
      padding: 0 4px;
      border-radius: 4px;
      background: var(--ua-accent-soft, rgba(2, 132, 199, 0.16));
      color: var(--ua-accent, #38bdf8);
      border: 1px solid var(--ua-border-soft, rgba(148, 163, 184, 0.2));
      flex-shrink: 0;
    }
    .dt-pin-badge {
      font-size: 9px;
      font-weight: 700;
      padding: 0 4px;
      border-radius: 999px;
      background: var(--ua-accent2, #ea580c);
      color: #fff;
      flex-shrink: 0;
    }
    .dt-replace-btn {
      display: none;
      border: none;
      background: var(--ua-surface, #1e293b);
      color: var(--ua-text, #e2e8f0);
      border-radius: 4px;
      padding: 0 4px;
      font-size: 10px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .dt-row:hover .dt-replace-btn { display: inline-flex; }
    .dt-replace-btn:hover { background: var(--ua-accent-btn, #0284c7); color: #fff; }
    .dt-footer {
      padding: 4px 8px;
      background: var(--ua-header-bg, #1e293b);
      border-top: 1px solid var(--ua-border-soft, rgba(148, 163, 184, 0.14));
      color: var(--ua-muted, #94a3b8);
      font-size: 10px;
      flex-shrink: 0;
    }
  `;

  function shouldSkip(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return true;
    const tag = node.tagName.toLowerCase();
    if (IGNORED_TAGS.has(tag)) return true;
    if (node.id && IGNORED_IDS.has(node.id)) return true;
    return false;
  }

  function validChildren(node) {
    const out = [];
    for (const child of Array.from(node.children || [])) {
      if (!shouldSkip(child)) out.push(child);
    }
    return out;
  }

  function elementSearchText(node) {
    const tag = node.tagName.toLowerCase();
    const id = node.id ? `#${node.id}` : '';
    const cls = Array.from(node.classList || []).map((c) => `.${c}`).join('');
    return `${tag}${id}${cls}`.toLowerCase();
  }

  function createTreeController({
    shadowRoot,
    onHover,
    onHoverEnd,
    onSelect,
    onReplace,
    onToggleOpen,
    getPinsMap,
    getSelectedElement,
  }) {
    const expanded = new WeakSet();
    let isOpen = false;
    let query = '';
    let maxNodes = 450;

    // По умолчанию раскрываем body и его прямых детей первого уровня
    if (document.body) {
      expanded.add(document.body);
      for (const ch of validChildren(document.body).slice(0, 12)) {
        if (validChildren(ch).length > 0 && ch.tagName.toLowerCase() === 'main') {
          expanded.add(ch);
        }
      }
    }

    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'dt-toggle-chip hidden';
    chip.textContent = 'DOM ▸';
    chip.title = 'Открыть дерево элементов страницы';
    chip.addEventListener('click', () => {
      isOpen = true;
      if (onToggleOpen) onToggleOpen(true);
      render();
    });

    const panel = document.createElement('div');
    panel.className = 'dt-panel hidden';

    const header = document.createElement('div');
    header.className = 'dt-header';
    const title = document.createElement('span');
    title.className = 'dt-title';
    title.textContent = 'Дерево DOM';
    const headBtns = document.createElement('div');
    headBtns.style.display = 'flex';
    headBtns.style.gap = '4px';

    const btnRefresh = document.createElement('button');
    btnRefresh.type = 'button';
    btnRefresh.className = 'btn btn-sm btn-icon';
    btnRefresh.textContent = '↻';
    btnRefresh.title = 'Обновить дерево элементов';
    btnRefresh.addEventListener('click', () => render());

    const btnCollapse = document.createElement('button');
    btnCollapse.type = 'button';
    btnCollapse.className = 'btn btn-sm btn-icon';
    btnCollapse.textContent = '◂';
    btnCollapse.title = 'Свернуть дерево в левый верхний угол';
    btnCollapse.addEventListener('click', () => {
      isOpen = false;
      if (onHoverEnd) onHoverEnd();
      if (onToggleOpen) onToggleOpen(false);
      render();
    });
    headBtns.append(btnRefresh, btnCollapse);
    header.append(title, headBtns);

    // Перетаскивание панели дерева DOM за шапку
    header.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = panel.getBoundingClientRect();
      const origX = rect.left;
      const origY = rect.top;

      const onMove = (ev) => {
        const nextX = Math.max(8, Math.min(origX + (ev.clientX - startX), window.innerWidth - 120));
        const nextY = Math.max(8, Math.min(origY + (ev.clientY - startY), window.innerHeight - 60));
        panel.style.left = `${Math.round(nextX)}px`;
        panel.style.top = `${Math.round(nextY)}px`;
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
    });

    const searchWrap = document.createElement('div');
    searchWrap.className = 'dt-search-wrap';
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'dt-search';
    searchInput.placeholder = 'Фильтр: main, #id, .class…';
    searchInput.addEventListener('input', () => {
      query = searchInput.value.trim().toLowerCase();
      renderRows();
    });
    searchWrap.appendChild(searchInput);

    const body = document.createElement('div');
    body.className = 'dt-body';

    const footer = document.createElement('div');
    footer.className = 'dt-footer';
    footer.textContent = 'Клик — выбрать · ⇄ / Shift — заменить текущий';

    panel.append(header, searchWrap, body, footer);
    shadowRoot.append(chip, panel);

    function expandAncestors(node) {
      let cur = node ? node.parentElement : null;
      while (cur && cur !== document.documentElement) {
        expanded.add(cur);
        cur = cur.parentElement;
      }
    }

    function matchesSubtree(node, q, cache) {
      if (!q) return true;
      if (cache.has(node)) return cache.get(node);
      if (elementSearchText(node).includes(q)) {
        cache.set(node, true);
        return true;
      }
      for (const ch of validChildren(node)) {
        if (matchesSubtree(ch, q, cache)) {
          cache.set(node, true);
          return true;
        }
      }
      cache.set(node, false);
      return false;
    }

    let renderedCount = 0;
    function renderRows() {
      const prevScroll = body.scrollTop;
      body.textContent = '';
      renderedCount = 0;

      const rootEl = document.body;
      if (!rootEl) return;

      const pinsMap = getPinsMap ? getPinsMap() : new Map();
      const selectedEl = getSelectedElement ? getSelectedElement() : null;
      const matchCache = new Map();
      let selectedRow = null;

      const visit = (node, depth) => {
        if (renderedCount >= maxNodes) return;
        if (query && !matchesSubtree(node, query, matchCache)) return;
        renderedCount += 1;

        const children = validChildren(node);
        const hasChildren = children.length > 0;
        const isExpanded = Boolean(query) || expanded.has(node);

        const row = document.createElement('div');
        row.className = `dt-row${node === selectedEl ? ' selected' : ''}`;
        row.style.paddingLeft = `${4 + depth * 12}px`;

        const caret = document.createElement('button');
        caret.type = 'button';
        caret.className = `dt-caret${hasChildren ? '' : ' empty'}`;
        caret.textContent = hasChildren ? (isExpanded ? '▾' : '▸') : '•';
        caret.addEventListener('click', (e) => {
          e.stopPropagation();
          if (expanded.has(node)) expanded.delete(node);
          else expanded.add(node);
          renderRows();
        });

        const label = document.createElement('span');
        label.className = 'dt-label';
        const tagSpan = document.createElement('span');
        tagSpan.className = 'dt-tag';
        tagSpan.textContent = node.tagName.toLowerCase();
        label.appendChild(tagSpan);

        if (node.id) {
          const idSpan = document.createElement('span');
          idSpan.className = 'dt-id';
          idSpan.textContent = `#${node.id}`;
          label.appendChild(idSpan);
        }

        const classes = Array.from(node.classList || []).filter((c) => c && !c.startsWith('__agent')).slice(0, 3);
        if (classes.length > 0) {
          const clsSpan = document.createElement('span');
          clsSpan.className = 'dt-cls';
          clsSpan.textContent = classes.map((c) => `.${c}`).join('');
          label.appendChild(clsSpan);
        }
        label.title = elementSearchText(node);

        row.append(caret, label);

        // Компактный бейдж grid / flex (как в DevTools!)
        let displayVal = '';
        try {
          displayVal = getComputedStyle(node).display;
        } catch {
          displayVal = '';
        }
        if (displayVal === 'flex' || displayVal === 'inline-flex') {
          const badge = document.createElement('span');
          badge.className = 'dt-layout-badge';
          badge.textContent = 'flex';
          row.appendChild(badge);
        } else if (displayVal === 'grid' || displayVal === 'inline-grid') {
          const badge = document.createElement('span');
          badge.className = 'dt-layout-badge';
          badge.textContent = 'grid';
          row.appendChild(badge);
        }

        const pinId = pinsMap.get(node);
        if (pinId !== undefined) {
          const pBadge = document.createElement('span');
          pBadge.className = 'dt-pin-badge';
          pBadge.textContent = `#${pinId}`;
          row.appendChild(pBadge);
        }

        if (selectedEl && node !== selectedEl && onReplace) {
          const repBtn = document.createElement('button');
          repBtn.type = 'button';
          repBtn.className = 'dt-replace-btn';
          repBtn.textContent = '⇄';
          repBtn.title = 'Переключить текущий активный пин на этот блок';
          repBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            onReplace(node);
          });
          row.appendChild(repBtn);
        }

        row.addEventListener('mouseenter', () => {
          if (onHover) onHover(node);
        });
        row.addEventListener('mouseleave', () => {
          if (onHoverEnd) onHoverEnd();
        });
        row.addEventListener('click', (e) => {
          if (e.shiftKey && selectedEl && node !== selectedEl && onReplace) {
            onReplace(node);
          } else if (onSelect) {
            onSelect(node);
          }
        });

        body.appendChild(row);
        if (node === selectedEl) selectedRow = row;

        if (hasChildren && isExpanded) {
          for (const ch of children) visit(ch, depth + 1);
        }
      };

      visit(rootEl, 0);
      body.scrollTop = prevScroll;
      if (selectedRow && !query && prevScroll === 0) {
        selectedRow.scrollIntoView({ block: 'nearest' });
      }
    }

    let overlayVisible = true;
    let shouldShowChip = false;

    function render() {
      if (!overlayVisible || !shouldShowChip) {
        chip.classList.add('hidden');
        panel.classList.add('hidden');
        return;
      }
      if (isOpen) {
        chip.classList.add('hidden');
        panel.classList.remove('hidden');
        renderRows();
      } else {
        panel.classList.add('hidden');
        chip.classList.remove('hidden');
      }
    }

    return {
      setOpen(val) {
        isOpen = Boolean(val);
        render();
      },
      setVisibility({ visible, showEntry }) {
        overlayVisible = Boolean(visible);
        shouldShowChip = Boolean(showEntry);
        render();
      },
      focusElement(node) {
        if (node) expandAncestors(node);
        if (isOpen) renderRows();
      },
      refresh() {
        if (isOpen) renderRows();
      },
    };
  }

  window.__UIAnnotatorDomTree = {
    CSS: TREE_CSS,
    createTreeController,
  };
})();
