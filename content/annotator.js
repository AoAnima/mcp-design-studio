/**
 * Основной content-скрипт UI Annotator.
 * Создаёт изолированный оверлей в Shadow DOM:
 * - подсветка и выбор блоков на странице
 * - номерные маркеры #1, #2...
 * - перетаскиваемая мини-панель стилей и комментариев
 * - синхронизация JSON в DOM (#__agent_ui_feedback) для чтения агентом через Firefox MCP
 * - обработка команд агента через CustomEvent('agent-ui-feedback:command')
 */

(function () {
  if (window.__UIAnnotatorInitialized) return;
  window.__UIAnnotatorInitialized = true;

  const api = typeof browser !== 'undefined' ? browser : chrome;
  const IS_SIDEBAR = Boolean(window.__UI_ANNOTATOR_SIDEBAR_MODE__);
  const helper = window.__UIAnnotatorStylesHelper;
  const colorPicker = window.__UIAnnotatorColorPicker;
  const shadowEditor = window.__UIAnnotatorShadowEditor;
  const domTree = window.__UIAnnotatorDomTree;
  if (!helper) {
    console.error('[UI Annotator] Не загружен styles_helper.js');
    return;
  }

  const HOST_ID = '__agent-ui-annotator-host';
  const BRIDGE_ID = '__agent_ui_feedback';
  const STORAGE_KEY_PREFIX = 'ui_annotator_v1::';
  const SETTINGS_STORAGE_KEY = 'ui_annotator_settings_v1';

  /** Доступные темы оформления панели. */
  const ТЕМЫ_ОФОРМЛЕНИЯ = [
    {
      id: 'slate',
      name: 'Slate Dark',
      desc: 'Текущая тёмная тема',
      swatches: ['#0f172a', '#1e293b', '#38bdf8', '#22c55e'],
    },
    {
      id: 'synthwave84',
      name: "Synthwave '84",
      desc: 'Неоновый ретровейв',
      swatches: ['#241b2f', '#2e2140', '#ff7edb', '#36f9f6'],
    },
    {
      id: 'light',
      name: 'Светлая',
      desc: 'Чистый светлый интерфейс',
      swatches: ['#ffffff', '#f1f5f9', '#0284c7', '#16a34a'],
    },
    {
      id: 'mint',
      name: 'Бледно-мятная',
      desc: 'Мягкая пастельная мята',
      swatches: ['#f1fbf7', '#ddf3ea', '#0d9488', '#059669'],
    },
  ];

  /** Ключ сохранения для текущей страницы (без hash). */
  function ключСтраницы() {
    return STORAGE_KEY_PREFIX + location.origin + location.pathname;
  }

  /** Внутреннее состояние аннотатора. */
  const состояние = {
    pickerActive: false,
    overlayVisible: true,
    previewMode: 'modified', // 'modified' | 'original'
    activeTab: 'edit', // 'edit' | 'list' | 'export'
    selectedPinId: null,
    hoveredElement: null,
    nextPinId: 1,
    pins: [], // { id, selector, meta, comment, styleChanges: { prop: { from, to } }, inlineBefore: {}, element: HTMLElement|null, createdAt }
    panelPos: { x: null, y: null },
    panelSize: { width: null, height: null },
    panelCollapsed: false,
    sidebarOpen: false,
    applyRequested: false,
    applyRequestedAt: null,
    expandedSides: {}, // { 'pinId:prop': true }
    collapsedGroups: { typography: false },
    showPageStyles: false,
    lastCommand: null,
    dockExpanded: false,
    lastRenderedPinId: null,
    lastRenderedTab: null,
    theme: 'slate',
    layout: 'studio', // 'studio' (плоские секции + боковой рейл) | 'cards' (классические карточки)
    treeOpen: false,
  };

  /** Создаём скрытый тег <script type="application/json"> как мост для MCP evaluate_script. */
  let bridgeEl = IS_SIDEBAR ? null : document.getElementById(BRIDGE_ID);
  if (!IS_SIDEBAR && !bridgeEl) {
    bridgeEl = document.createElement('script');
    bridgeEl.type = 'application/json';
    bridgeEl.id = BRIDGE_ID;
    (document.documentElement || document.head || document.body).appendChild(bridgeEl);
  }

  /** Создаём корневой хост с изолированным Shadow DOM. */
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.dataset.theme = состояние.theme;
  host.dataset.layout = состояние.layout;
  if (IS_SIDEBAR) host.dataset.sidebar = 'true';
  host.style.cssText = 'all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; position: fixed; inset: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;';
  const shadow = host.attachShadow({ mode: 'open' });
  (document.documentElement || document.body).appendChild(host);

  const стильShadow = document.createElement('style');
  стильShadow.textContent = `
    /* Тема по умолчанию: Slate Dark */
    :host, :host([data-theme="slate"]) {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      --ua-panel-bg: #0f172a;
      --ua-dock-bg: rgba(15, 23, 42, 0.94);
      --ua-header-bg: #1e293b;
      --ua-nav-bg: #162032;
      --ua-surface: #1e293b;
      --ua-surface-hover: #334155;
      --ua-surface-soft: rgba(30, 41, 59, 0.48);
      --ua-surface-head: rgba(30, 41, 59, 0.88);
      --ua-input-bg: #0f172a;
      --ua-code-bg: #020617;
      --ua-code-text: #bae6fd;
      --ua-text: #e2e8f0;
      --ua-text-strong: #f8fafc;
      --ua-muted: #94a3b8;
      --ua-selector: #93c5fd;
      --ua-border: rgba(148, 163, 184, 0.25);
      --ua-border-soft: rgba(148, 163, 184, 0.16);
      --ua-border-strong: #cbd5e1;
      --ua-accent: #38bdf8;
      --ua-accent-btn: #0284c7;
      --ua-accent-btn-hover: #0369a1;
      --ua-accent-soft: rgba(2, 132, 199, 0.18);
      --ua-accent2: #ea580c;
      --ua-accent2-hover: #c2410c;
      --ua-changed: #4ade80;
      --ua-changed-bg: rgba(34, 197, 94, 0.10);
      --ua-changed-border: rgba(34, 197, 94, 0.32);
      --ua-changed-text: #bbf7d0;
      --ua-danger: #fca5a5;
      --ua-danger-border: rgba(248, 113, 113, 0.38);
      --ua-danger-hover: rgba(220, 38, 38, 0.24);
      --ua-hint-bg: rgba(245, 158, 11, 0.12);
      --ua-hint-border: rgba(245, 158, 11, 0.35);
      --ua-hint-text: #fde68a;
      --ua-track: #475569;
      --ua-thumb: #64748b;
      --ua-thumb-border: #e2e8f0;
      --ua-scroll: #334155;
      --ua-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
      --ua-panel-glow: none;
      color: var(--ua-text);
    }

    /* Тема: Synthwave '84 */
    :host([data-theme="synthwave84"]) {
      --ua-panel-bg: #241b2f;
      --ua-dock-bg: rgba(36, 27, 47, 0.94);
      --ua-header-bg: #2e2140;
      --ua-nav-bg: #2a1e3a;
      --ua-surface: #34294f;
      --ua-surface-hover: #463769;
      --ua-surface-soft: rgba(52, 41, 79, 0.45);
      --ua-surface-head: rgba(52, 41, 79, 0.85);
      --ua-input-bg: #1d1527;
      --ua-code-bg: #171020;
      --ua-code-text: #36f9f6;
      --ua-text: #f1e9ff;
      --ua-text-strong: #ffffff;
      --ua-muted: #b09bc9;
      --ua-selector: #fede5d;
      --ua-border: rgba(255, 126, 219, 0.32);
      --ua-border-soft: rgba(255, 126, 219, 0.18);
      --ua-border-strong: #ff7edb;
      --ua-accent: #36f9f6;
      --ua-accent-btn: #d946a8;
      --ua-accent-btn-hover: #ec4899;
      --ua-accent-soft: rgba(255, 126, 219, 0.18);
      --ua-accent2: #f97e72;
      --ua-accent2-hover: #f92aad;
      --ua-changed: #72f1b8;
      --ua-changed-bg: rgba(114, 241, 184, 0.10);
      --ua-changed-border: rgba(114, 241, 184, 0.35);
      --ua-changed-text: #a7f3d0;
      --ua-danger: #ff7a90;
      --ua-danger-border: rgba(254, 68, 80, 0.48);
      --ua-danger-hover: rgba(254, 68, 80, 0.22);
      --ua-hint-bg: rgba(254, 222, 93, 0.12);
      --ua-hint-border: rgba(254, 222, 93, 0.40);
      --ua-hint-text: #fede5d;
      --ua-track: #524273;
      --ua-thumb: #ff7edb;
      --ua-thumb-border: #ffffff;
      --ua-scroll: #5c4680;
      --ua-shadow: 0 18px 48px rgba(10, 4, 20, 0.72), 0 0 22px rgba(255, 126, 219, 0.22);
      --ua-panel-glow: 0 0 1px rgba(54, 249, 246, 0.5);
    }

    /* Тема: Светлая */
    :host([data-theme="light"]) {
      --ua-panel-bg: #ffffff;
      --ua-dock-bg: rgba(255, 255, 255, 0.96);
      --ua-header-bg: #f1f5f9;
      --ua-nav-bg: #f8fafc;
      --ua-surface: #f1f5f9;
      --ua-surface-hover: #e2e8f0;
      --ua-surface-soft: rgba(241, 245, 249, 0.72);
      --ua-surface-head: #e9eff6;
      --ua-input-bg: #ffffff;
      --ua-code-bg: #f8fafc;
      --ua-code-text: #0f172a;
      --ua-text: #1e293b;
      --ua-text-strong: #0f172a;
      --ua-muted: #64748b;
      --ua-selector: #0369a1;
      --ua-border: #cbd5e1;
      --ua-border-soft: #e2e8f0;
      --ua-border-strong: #64748b;
      --ua-accent: #0284c7;
      --ua-accent-btn: #0284c7;
      --ua-accent-btn-hover: #0369a1;
      --ua-accent-soft: rgba(2, 132, 199, 0.12);
      --ua-accent2: #ea580c;
      --ua-accent2-hover: #c2410c;
      --ua-changed: #15803d;
      --ua-changed-bg: rgba(22, 163, 74, 0.09);
      --ua-changed-border: rgba(22, 163, 74, 0.35);
      --ua-changed-text: #166534;
      --ua-danger: #dc2626;
      --ua-danger-border: rgba(220, 38, 38, 0.35);
      --ua-danger-hover: rgba(220, 38, 38, 0.10);
      --ua-hint-bg: rgba(245, 158, 11, 0.12);
      --ua-hint-border: rgba(217, 119, 6, 0.38);
      --ua-hint-text: #92400e;
      --ua-track: #cbd5e1;
      --ua-thumb: #64748b;
      --ua-thumb-border: #ffffff;
      --ua-scroll: #cbd5e1;
      --ua-shadow: 0 18px 42px rgba(15, 23, 42, 0.18);
      --ua-panel-glow: none;
    }

    /* Тема: Бледно-мятная */
    :host([data-theme="mint"]) {
      --ua-panel-bg: #f1fbf7;
      --ua-dock-bg: rgba(241, 251, 247, 0.96);
      --ua-header-bg: #ddf3ea;
      --ua-nav-bg: #e7f7f0;
      --ua-surface: #dcf1e8;
      --ua-surface-hover: #c8e8db;
      --ua-surface-soft: rgba(220, 241, 232, 0.6);
      --ua-surface-head: #d4eee3;
      --ua-input-bg: #ffffff;
      --ua-code-bg: #e6f6ef;
      --ua-code-text: #114436;
      --ua-text: #174437;
      --ua-text-strong: #0d2f26;
      --ua-muted: #4b796b;
      --ua-selector: #0f766e;
      --ua-border: #add9c8;
      --ua-border-soft: #c9e8dc;
      --ua-border-strong: #3d8b75;
      --ua-accent: #0d9488;
      --ua-accent-btn: #0d9488;
      --ua-accent-btn-hover: #0f766e;
      --ua-accent-soft: rgba(13, 148, 136, 0.14);
      --ua-accent2: #d97706;
      --ua-accent2-hover: #b45309;
      --ua-changed: #047857;
      --ua-changed-bg: rgba(16, 185, 129, 0.12);
      --ua-changed-border: rgba(5, 150, 105, 0.35);
      --ua-changed-text: #065f46;
      --ua-danger: #c2410c;
      --ua-danger-border: rgba(194, 65, 12, 0.32);
      --ua-danger-hover: rgba(194, 65, 12, 0.10);
      --ua-hint-bg: rgba(245, 158, 11, 0.14);
      --ua-hint-border: rgba(217, 119, 6, 0.35);
      --ua-hint-text: #92400e;
      --ua-track: #b2dccb;
      --ua-thumb: #0d9488;
      --ua-thumb-border: #ffffff;
      --ua-scroll: #a3d2c0;
      --ua-shadow: 0 18px 42px rgba(13, 74, 58, 0.18);
      --ua-panel-glow: none;
    }

    *, *::before, *::after { box-sizing: border-box; }

    .hidden { display: none !important; }

    .hover-box {
      position: fixed;
      pointer-events: none;
      border: 2px solid #38bdf8;
      background: rgba(56, 189, 248, 0.10);
      border-radius: 3px;
      z-index: 2147483640;
      transition: top 40ms linear, left 40ms linear, width 40ms linear, height 40ms linear;
    }
    .hover-label {
      position: fixed;
      pointer-events: none;
      background: #0f172a;
      color: #38bdf8;
      border: 1px solid #38bdf8;
      font: 600 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      padding: 3px 6px;
      border-radius: 4px;
      white-space: nowrap;
      max-width: 360px;
      overflow: hidden;
      text-overflow: ellipsis;
      z-index: 2147483641;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
    }

    .pin-layer {
      position: fixed;
      inset: 0;
      pointer-events: none;
      z-index: 2147483642;
    }
    .pin-outline {
      position: fixed;
      pointer-events: none;
      border: 2px solid #f97316;
      background: rgba(249, 115, 22, 0.06);
      border-radius: 3px;
    }
    .pin-outline.selected {
      border-color: #38bdf8;
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.35);
      background: rgba(56, 189, 248, 0.06);
    }
    .pin-badge {
      position: fixed;
      pointer-events: auto;
      cursor: pointer;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      border-radius: 999px;
      background: #f97316;
      color: #ffffff;
      border: 2px solid #0f172a;
      font: 700 11px/18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      text-align: center;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
      transform: translate(-50%, -50%);
      user-select: none;
    }
    .pin-badge.selected {
      background: #0284c7;
      transform: translate(-50%, -50%) scale(1.12);
    }
    .pin-badge.has-diff::after {
      content: "";
      position: absolute;
      top: -2px;
      right: -2px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #22c55e;
      border: 1px solid #0f172a;
    }

    .dock {
      position: fixed;
      right: 16px;
      bottom: 16px;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px;
      background: var(--ua-dock-bg);
      color: var(--ua-text);
      border: 1px solid var(--ua-border);
      border-radius: 10px;
      box-shadow: var(--ua-shadow);
      backdrop-filter: blur(8px);
      pointer-events: auto;
      z-index: 2147483645;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
    }

    .panel {
      position: fixed;
      width: 340px;
      max-height: calc(100vh - 80px);
      display: flex;
      flex-direction: row;
      background: var(--ua-panel-bg);
      color: var(--ua-text);
      border: 1px solid var(--ua-border);
      border-radius: 12px;
      box-shadow: var(--ua-shadow);
      pointer-events: auto;
      z-index: 2147483646;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 12px;
      line-height: 1.4;
    }
    .panel.collapsed {
      height: auto !important;
      max-height: none !important;
    }
    .panel.collapsed .panel-nav,
    .panel.collapsed .tabs,
    .panel.collapsed .panel-body,
    .panel.collapsed .panel-footer,
    .panel.collapsed .panel-rail,
    .panel.collapsed .panel-resize-bl {
      display: none !important;
    }
    .panel.collapsed .panel-header {
      border-bottom: none;
    }
    :host([data-sidebar="true"]) .panel {
      position: fixed !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      max-height: 100vh !important;
      border: none !important;
      border-radius: 0 !important;
      box-shadow: none !important;
    }
    :host([data-sidebar="true"]) .panel-header {
      cursor: default;
    }
    :host([data-sidebar="true"]) .dock,
    :host([data-sidebar="true"]) .panel-resize-bl,
    :host([data-sidebar="true"]) .btn-collapse {
      display: none !important;
    }
    .panel-main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      max-height: 100%;
      height: 100%;
    }
    .panel-resize-bl {
      position: absolute;
      left: 0;
      bottom: 0;
      width: 16px;
      height: 16px;
      cursor: nesw-resize;
      z-index: 20;
      user-select: none;
    }
    .panel-resize-bl::before,
    .panel-resize-bl::after {
      content: "";
      position: absolute;
      left: 3px;
      bottom: 3px;
      border-left: 1.5px solid var(--ua-muted);
      border-bottom: 1.5px solid var(--ua-muted);
      border-bottom-left-radius: 1px;
      opacity: 0.65;
      pointer-events: none;
      transition: border-color 0.12s ease, opacity 0.12s ease;
    }
    .panel-resize-bl::before {
      width: 8px;
      height: 8px;
    }
    .panel-resize-bl::after {
      width: 4px;
      height: 4px;
      left: 5px;
      bottom: 5px;
    }
    .panel-resize-bl:hover::before,
    .panel-resize-bl:hover::after {
      border-color: var(--ua-accent);
      opacity: 1;
    }

    /* Тонкий вертикальный рейл вкладок справа (стиль Studio / Figma) */
    .panel-rail {
      display: none;
      width: 36px;
      flex-shrink: 0;
      flex-direction: column;
      align-items: center;
      padding: 6px 0;
      gap: 4px;
      background: var(--ua-header-bg);
      border-left: 1px solid var(--ua-border-soft);
    }
    .rail-btn {
      position: relative;
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--ua-muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
    }
    .rail-btn:hover {
      background: var(--ua-surface-hover);
      color: var(--ua-text-strong);
    }
    .rail-btn.active {
      background: var(--ua-accent-soft);
      color: var(--ua-accent);
    }
    .rail-btn.active::after {
      content: "";
      position: absolute;
      right: -4px;
      top: 5px;
      bottom: 5px;
      width: 2.5px;
      border-radius: 2px;
      background: var(--ua-accent);
    }
    .rail-btn svg {
      width: 15px;
      height: 15px;
      stroke: currentColor;
      fill: none;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .rail-badge {
      position: absolute;
      top: 1px;
      right: 1px;
      min-width: 13px;
      height: 13px;
      padding: 0 3px;
      border-radius: 999px;
      background: var(--ua-accent2);
      color: #fff;
      font: 700 8.5px/13px -apple-system, BlinkMacSystemFont, sans-serif;
      text-align: center;
    }
    .rail-spacer {
      flex: 1;
    }

    /* Режим Studio: плоские секции без скруглений и отступов + правый рейл */
    :host([data-layout="studio"]) .panel {
      width: 368px;
      border-radius: 6px;
    }
    :host([data-layout="studio"]) .panel-rail {
      display: flex;
    }
    :host([data-layout="studio"]) .tabs {
      display: none;
    }
    :host([data-layout="studio"]) .panel-body {
      padding: 0;
      gap: 0;
    }
    :host([data-layout="studio"]) .comment-box {
      padding: 8px 10px;
      border-bottom: 1px solid var(--ua-border-soft);
    }
    :host([data-layout="studio"]) .comment-input {
      border-radius: 4px;
      min-height: 50px;
    }
    :host([data-layout="studio"]) .diff-summary {
      border: none;
      border-bottom: 1px solid var(--ua-changed-border);
      border-radius: 0;
      padding: 6px 10px;
    }
    :host([data-layout="studio"]) .group {
      border: none;
      border-bottom: 1px solid var(--ua-border-soft);
      border-radius: 0;
      background: transparent;
    }
    :host([data-layout="studio"]) .group-header {
      background: var(--ua-surface-soft);
      padding: 6px 10px;
      font-size: 11px;
    }
    :host([data-layout="studio"]) .group-content {
      padding: 7px 10px;
      gap: 5px;
    }
    :host([data-layout="studio"]) .pin-item {
      border: none;
      border-bottom: 1px solid var(--ua-border-soft);
      border-radius: 0;
      padding: 8px 10px;
    }
    :host([data-layout="studio"]) .studio-pad {
      padding: 8px 10px;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 8px 10px;
      background: var(--ua-header-bg);
      border-bottom: 1px solid var(--ua-border-soft);
      cursor: move;
      user-select: none;
    }
    .panel-title {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-weight: 600;
      font-size: 12px;
      color: var(--ua-text-strong);
    }
    .panel-title-badge {
      background: var(--ua-accent-btn);
      color: #fff;
      border-radius: 999px;
      padding: 1px 7px;
      font-size: 11px;
      font-weight: 700;
      flex-shrink: 0;
    }
    .panel-selector {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--ua-selector);
      font: 500 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .header-pin-select {
      flex: 1;
      min-width: 0;
      max-width: 100%;
      background: var(--ua-surface-soft);
      color: var(--ua-selector);
      border: 1px solid var(--ua-border-soft);
      border-radius: 5px;
      padding: 2px 5px;
      font: 500 11px/1.25 ui-monospace, SFMono-Regular, Menlo, monospace;
      outline: none;
      cursor: pointer;
      text-overflow: ellipsis;
    }
    .header-pin-select:hover,
    .header-pin-select:focus {
      border-color: var(--ua-accent);
      background: var(--ua-input-bg);
    }
    .header-pin-select option {
      background: var(--ua-panel-bg);
      color: var(--ua-text);
    }

    .panel-nav {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 6px 10px;
      background: var(--ua-nav-bg);
      border-bottom: 1px solid var(--ua-border-soft);
    }
    .dims-pill {
      margin-left: auto;
      color: var(--ua-muted);
      font: 500 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .tabs {
      display: flex;
      gap: 2px;
      padding: 4px 8px;
      background: var(--ua-panel-bg);
      border-bottom: 1px solid var(--ua-border-soft);
    }
    .tab {
      flex: 1;
      border: none;
      background: transparent;
      color: var(--ua-muted);
      padding: 5px 6px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
    .tab:hover { background: var(--ua-surface-soft); color: var(--ua-text-strong); }
    .tab.active { background: var(--ua-surface); color: var(--ua-accent); }
    .tab-icon { flex: 0 0 30px; }

    .panel-body {
      padding: 10px;
      overflow-y: auto;
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .panel-body::-webkit-scrollbar { width: 6px; }
    .panel-body::-webkit-scrollbar-thumb { background: var(--ua-scroll); border-radius: 3px; }

    .btn {
      appearance: none;
      border: 1px solid var(--ua-border);
      background: var(--ua-surface);
      color: var(--ua-text);
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      line-height: 1.3;
    }
    .btn:hover { background: var(--ua-surface-hover); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary { background: var(--ua-accent-btn); border-color: var(--ua-accent-btn); color: #fff; }
    .btn-primary:hover { background: var(--ua-accent-btn-hover); }
    .btn-accent { background: var(--ua-accent2); border-color: var(--ua-accent2); color: #fff; }
    .btn-accent:hover { background: var(--ua-accent2-hover); }
    .btn-pick-bright {
      background: linear-gradient(135deg, #22c55e, #16a34a);
      border-color: #4ade80;
      color: #ffffff;
      font-weight: 700;
      box-shadow: 0 0 0 1px rgba(74, 222, 128, 0.35), 0 2px 10px rgba(34, 197, 94, 0.35);
    }
    .btn-pick-bright:hover {
      background: linear-gradient(135deg, #16a34a, #15803d);
      border-color: #86efac;
    }
    .btn-pick-bright.active {
      background: linear-gradient(135deg, #10b981, #059669);
      border-color: #a7f3d0;
      box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.5), 0 2px 12px rgba(16, 185, 129, 0.45);
    }
    .btn-apply-agent {
      background: linear-gradient(135deg, #38bdf8, #0284c7);
      border-color: #7dd3fc;
      color: #ffffff;
      font-weight: 700;
      box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.35), 0 2px 10px rgba(2, 132, 199, 0.35);
    }
    .btn-apply-agent:hover {
      background: linear-gradient(135deg, #0ea5e9, #0369a1);
      border-color: #bae6fd;
    }
    .btn-apply-agent.pending {
      background: linear-gradient(135deg, #f59e0b, #d97706);
      border-color: #fde68a;
      color: #ffffff;
    }
    .sidebar-dock {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
      padding: 7px 10px;
      background: var(--ua-nav-bg);
      border-top: 1px solid var(--ua-border-soft);
      flex-shrink: 0;
    }
    .btn-danger { color: var(--ua-danger); border-color: var(--ua-danger-border); }
    .btn-danger:hover { background: var(--ua-danger-hover); }
    .btn-icon { padding: 3px 6px; min-width: 24px; justify-content: center; }
    .btn-sm { padding: 2px 6px; font-size: 10px; }

    .comment-box {
      flex-shrink: 0;
    }
    .comment-box label {
      display: block;
      font-size: 12px;
      font-weight: 600;
      color: var(--ua-text);
      margin-bottom: 4px;
    }
    .comment-input {
      width: 100%;
      min-height: 58px;
      resize: vertical;
      background: var(--ua-input-bg);
      color: var(--ua-text-strong);
      border: 1px solid var(--ua-border);
      border-radius: 7px;
      padding: 6px 8px;
      font: 400 12px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      outline: none;
    }
    .comment-input:focus { border-color: var(--ua-accent); }

    .group {
      flex-shrink: 0;
      border: 1px solid var(--ua-border-soft);
      border-radius: 8px;
      background: var(--ua-surface-soft);
      overflow: hidden;
    }
    .group-header {
      width: 100%;
      border: none;
      background: var(--ua-surface-head);
      color: var(--ua-text);
      padding: 6px 9px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      cursor: pointer;
    }
    .group-header:hover { color: var(--ua-text-strong); }
    .group-content {
      padding: 7px 8px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .control-row {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .control-inline {
      display: flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .control-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .control-label {
      font-size: 12px;
      color: var(--ua-text);
      display: flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }
    .control-inline > .control-label {
      width: clamp(104px, 40%, 240px);
      flex-shrink: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .control-label.changed { color: var(--ua-changed); font-weight: 600; }
    .changed-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--ua-changed);
      display: inline-block;
      flex-shrink: 0;
    }
    .control-inputs {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .control-actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .range-input {
      flex: 1;
      min-width: 48px;
      appearance: none;
      -moz-appearance: none;
      background: transparent;
      cursor: pointer;
      height: 14px;
      margin: 0;
    }
    .range-input::-moz-range-track {
      height: 3px;
      border-radius: 999px;
      background: var(--ua-track);
    }
    .range-input::-moz-range-progress {
      height: 3px;
      border-radius: 999px;
      background: var(--ua-accent);
    }
    .range-input::-moz-range-thumb {
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: var(--ua-thumb);
      border: 1.5px solid var(--ua-thumb-border);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
      box-sizing: border-box;
    }
    .range-input:hover::-moz-range-thumb {
      background: var(--ua-accent);
      border-color: #ffffff;
    }
    .range-input::-webkit-slider-runnable-track {
      height: 3px;
      border-radius: 999px;
      background: var(--ua-track);
    }
    .range-input::-webkit-slider-thumb {
      appearance: none;
      width: 11px;
      height: 11px;
      margin-top: -4px;
      border-radius: 50%;
      background: var(--ua-thumb);
      border: 1.5px solid var(--ua-thumb-border);
    }
    .text-input, .select-input {
      background: var(--ua-input-bg);
      color: var(--ua-text-strong);
      border: 1px solid var(--ua-border);
      border-radius: 5px;
      padding: 2px 5px;
      font: 500 10.5px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
      outline: none;
    }
    .text-input:focus, .select-input:focus { border-color: var(--ua-accent); }
    .text-input.num { width: 52px; flex-shrink: 0; text-align: right; padding: 2px 4px; }
    .color-input {
      width: 28px;
      height: 22px;
      padding: 0;
      border: 1px solid var(--ua-border);
      border-radius: 4px;
      background: transparent;
      cursor: pointer;
    }

    .sides-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 4px;
      margin-top: 3px;
      padding: 5px;
      background: var(--ua-surface-soft);
      border-radius: 6px;
    }
    .side-cell {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .side-cell span {
      width: 14px;
      text-align: center;
      color: var(--ua-muted);
      font-size: 11px;
    }
    .side-cell .text-input {
      flex: 1;
      min-width: 0;
      width: 100%;
    }

    .diff-summary {
      flex-shrink: 0;
      background: var(--ua-changed-bg);
      padding: 6px 8px;
      font: 500 10.5px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--ua-changed-text);
      max-height: 118px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .diff-summary::-webkit-scrollbar { width: 5px; }
    .diff-summary::-webkit-scrollbar-thumb { background: var(--ua-scroll); border-radius: 3px; }
    .diff-empty {
      color: var(--ua-muted);
      font-style: italic;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      font-size: 11px;
    }
    .diff-count-badge {
      background: var(--ua-changed-bg);
      color: var(--ua-changed);
      border: 1px solid var(--ua-changed-border);
      border-radius: 999px;
      padding: 0 6px;
      font-size: 10px;
      font-weight: 700;
      margin-left: 6px;
    }
    .diff-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .diff-from { color: var(--ua-muted); text-decoration: line-through; }
    .diff-to { color: var(--ua-changed); font-weight: 600; }

    .page-style-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      align-items: center;
      font-size: 10.5px;
    }
    .page-style-prop {
      color: var(--ua-selector);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .pin-item {
      flex-shrink: 0;
      border: 1px solid var(--ua-border-soft);
      border-radius: 8px;
      padding: 7px 8px;
      background: var(--ua-surface-soft);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .pin-item:hover { background: var(--ua-surface-hover); }
    .pin-item.selected { border-color: var(--ua-accent); background: var(--ua-accent-soft); }
    .pin-item-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .pin-item-comment {
      color: var(--ua-text);
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .pin-item-meta {
      color: var(--ua-muted);
      font: 400 10px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .export-pre {
      margin: 0;
      padding: 8px;
      background: var(--ua-code-bg);
      border: 1px solid var(--ua-border-soft);
      border-radius: 7px;
      color: var(--ua-code-text);
      font: 400 10.5px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace;
      max-height: 290px;
      overflow: auto;
      white-space: pre;
    }

    .panel-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 7px 10px 7px 18px;
      background: var(--ua-header-bg);
      border-top: 1px solid var(--ua-border-soft);
    }

    .empty-state {
      padding: 18px 10px;
      text-align: center;
      color: var(--ua-muted);
      font-size: 12px;
    }

    .toast {
      position: fixed;
      right: 16px;
      bottom: 62px;
      background: var(--ua-panel-bg);
      color: var(--ua-changed);
      border: 1px solid var(--ua-changed-border);
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 11.5px;
      font-weight: 600;
      box-shadow: var(--ua-shadow);
      pointer-events: none;
      z-index: 2147483647;
    }

    .font-hint {
      margin-top: 3px;
      padding: 5px 7px;
      background: var(--ua-hint-bg);
      border: 1px solid var(--ua-hint-border);
      border-radius: 6px;
      color: var(--ua-hint-text);
      font-size: 11.5px;
      line-height: 1.35;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    /* Карточки тем в панели настроек */
    .theme-grid {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .theme-card {
      width: 100%;
      border: 1px solid var(--ua-border);
      background: var(--ua-surface-soft);
      color: var(--ua-text);
      border-radius: 8px;
      padding: 8px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      text-align: left;
    }
    .theme-card:hover {
      background: var(--ua-surface-hover);
    }
    .theme-card.active {
      border-color: var(--ua-accent);
      background: var(--ua-accent-soft);
    }
    .theme-card-info {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }
    .theme-card-name {
      font-size: 12px;
      font-weight: 700;
      color: var(--ua-text-strong);
    }
    .theme-card-desc {
      font-size: 10.5px;
      color: var(--ua-muted);
    }
    .theme-swatches {
      display: inline-flex;
      gap: 3px;
      flex-shrink: 0;
    }
    .theme-swatch {
      width: 14px;
      height: 14px;
      border-radius: 4px;
      border: 1px solid rgba(128, 128, 128, 0.35);
    }
    .preset-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 3px;
      max-height: 54px;
      overflow-y: auto;
    }
    .grid-stepper-row {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .grid-stepper {
      display: inline-flex;
      align-items: center;
      border: 1px solid var(--ua-border);
      border-radius: 5px;
      background: var(--ua-input-bg);
      overflow: hidden;
      flex-shrink: 0;
    }
    .grid-stepper input {
      width: 34px;
      border: none;
      background: transparent;
      color: var(--ua-text-strong);
      text-align: center;
      padding: 2px 0;
      font: 600 11px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
      outline: none;
      appearance: textfield;
      -moz-appearance: textfield;
    }
    .grid-stepper input::-webkit-inner-spin-button,
    .grid-stepper input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .grid-stepper-btns {
      display: flex;
      flex-direction: column;
      border-left: 1px solid var(--ua-border-soft);
    }
    .grid-stepper-btns button {
      border: none;
      background: var(--ua-surface);
      color: var(--ua-text);
      font-size: 7px;
      line-height: 1;
      padding: 1px 4px;
      cursor: pointer;
    }
    .grid-stepper-btns button:hover {
      background: var(--ua-accent-btn);
      color: #fff;
    }
    .group-badge {
      font-size: 10px;
      color: #38bdf8;
      background: rgba(56, 189, 248, 0.14);
      padding: 1px 5px;
      border-radius: 999px;
      text-transform: none;
      letter-spacing: 0;
      margin-left: 5px;
    }

    ${colorPicker ? colorPicker.CSS : ''}
    ${shadowEditor ? shadowEditor.CSS : ''}
    ${domTree ? domTree.CSS : ''}
  `;
  shadow.appendChild(стильShadow);

  const hoverBox = el('div', 'hover-box hidden');
  const hoverLabel = el('div', 'hover-label hidden');
  const pinLayer = el('div', 'pin-layer');
  const dockEl = el('div', 'dock hidden');
  const panelEl = el('div', 'panel hidden');
  const toastEl = el('div', 'toast hidden');
  const applySignalEl = el('span', 'hidden');
  applySignalEl.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0.01;pointer-events:none;';

  shadow.appendChild(hoverBox);
  shadow.appendChild(hoverLabel);
  shadow.appendChild(pinLayer);
  shadow.appendChild(dockEl);
  shadow.appendChild(panelEl);
  shadow.appendChild(toastEl);
  shadow.appendChild(applySignalEl);

  /** Сохраняет глобальные настройки расширения (тема, стиль панели, состояние дерева DOM). */
  function сохранитьНастройки() {
    try {
      api.storage.local.set({
        [SETTINGS_STORAGE_KEY]: {
          theme: состояние.theme,
          layout: состояние.layout,
          treeOpen: состояние.treeOpen,
          panelSize: состояние.panelSize,
        },
      });
    } catch {
      // ignore
    }
  }

  /** Инициализация левой сворачиваемой панели дерева DOM. */
  const treeCtrl = domTree
    ? domTree.createTreeController({
        shadowRoot: shadow,
        onHover: (node) => показатьПодсветкуЭлемента(node),
        onHoverEnd: () => {
          if (!состояние.pickerActive) скрытьHover();
        },
        onSelect: (node) => инспектироватьЭлементИзДерева(node),
        onReplace: (node) => {
          const активный = найтиПин(состояние.selectedPinId);
          if (активный) {
            сменитьЭлементПина(активный, node);
          } else {
            инспектироватьЭлементИзДерева(node);
          }
        },
        onToggleOpen: (open) => {
          состояние.treeOpen = Boolean(open);
          сохранитьНастройки();
        },
        getPinsMap: () => {
          const map = new Map();
          for (const p of состояние.pins) {
            if (p.isDraft && !пинИмеетПравки(p)) continue;
            const elem = элементПина(p);
            if (elem) map.set(elem, p.id);
          }
          return map;
        },
        getSelectedElement: () => {
          const активный = найтиПин(состояние.selectedPinId);
          return активный ? элементПина(активный) : null;
        },
      })
    : null;

  let toastTimer = null;
  function показатьУведомление(текст) {
    toastEl.textContent = текст;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 1800);
  }

  /** Вспомогательный конструктор DOM-элементов (безопасно, без innerHTML). */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  /** Проверка, принадлежит ли элемент нашему собственному оверлею. */
  function нашЭлемент(node) {
    return node === host || node === bridgeEl || (node && node.getRootNode && node.getRootNode() === shadow);
  }

  /** Безопасный поиск пина по id. */
  function найтиПин(id) {
    return состояние.pins.find((p) => p.id === id) || null;
  }

  /** Проверяет, есть ли у блока хотя бы одна CSS-правка или комментарий. */
  function пинИмеетПравки(пин) {
    if (!пин) return false;
    return Boolean((пин.comment || '').trim()) || Object.keys(пин.styleChanges || {}).length > 0;
  }

  /** Удаляет временные черновики из дерева DOM, в которые не было внесено правок. */
  function удалитьПустыеЧерновики(кромеId = null) {
    const было = состояние.pins.length;
    состояние.pins = состояние.pins.filter((p) => !p.isDraft || p.id === кромеId || пинИмеетПравки(p));
    if (состояние.pins.length !== было && состояние.pins.length === 0) {
      состояние.nextPinId = 1;
    }
  }

  /** Универсальное чтение computed-стилей (работает и для реального DOM, и для прокси сайдбара). */
  function прочитатьСтили(элемент) {
    if (элемент && элемент._isVirtual) {
      const map = элемент._computed || {};
      return {
        display: map.display || '',
        boxShadow: map['box-shadow'] || 'none',
        getPropertyValue: (p) => map[p] || '',
      };
    }
    return getComputedStyle(элемент);
  }

  /** Находит DOM-элемент пина (если потерян после мутации — ищет заново по селектору). */
  function элементПина(пин) {
    if (!пин) return null;
    if (IS_SIDEBAR) return пин._virtualEl || null;
    if (пин.element && document.documentElement.contains(пин.element)) {
      return пин.element;
    }
    try {
      const найден = document.querySelector(пин.selector);
      if (найден) {
        пин.element = найден;
        return найден;
      }
    } catch {
      return null;
    }
    return null;
  }

  /** Применяет или откатывает styleChanges на элементе в зависимости от previewMode. */
  function применитьСтилиПина(пин) {
    const элемент = элементПина(пин);
    if (!элемент) return;
    if (!пин.inlineBefore) пин.inlineBefore = {};

    const свойства = Object.keys(пин.styleChanges || {});
    for (const свойство of свойства) {
      if (состояние.previewMode === 'original') {
        const исходное = пин.inlineBefore[свойство];
        if (исходное) {
          элемент.style.setProperty(свойство, исходное);
        } else {
          элемент.style.removeProperty(свойство);
        }
      } else {
        const правка = пин.styleChanges[свойство];
        элемент.style.setProperty(свойство, правка.to, 'important');
      }
    }
  }

  /** Полностью восстанавливает исходные inline-стили элемента пина. */
  function восстановитьСтилиПина(пин) {
    const элемент = элементПина(пин);
    if (!элемент) return;
    for (const свойство of Object.keys(пин.styleChanges || {})) {
      const исходное = пин.inlineBefore ? пин.inlineBefore[свойство] : '';
      if (исходное) {
        элемент.style.setProperty(свойство, исходное);
      } else {
        элемент.style.removeProperty(свойство);
      }
    }
  }

  /** Записывает одну CSS-правку на элемент пина (и хранит чистый diff before -> after). */
  function установитьСвойствоПина(пин, свойство, новоеЗначение) {
    if (IS_SIDEBAR) {
      if (!пин.styleChanges) пин.styleChanges = {};
      const норм = String(новоеЗначение ?? '').trim();
      const computed = прочитатьСтили(элементПина(пин)).getPropertyValue(свойство).trim();
      if (!(свойство in пин.styleChanges)) {
        пин.styleChanges[свойство] = { from: computed || '', to: норм };
      } else {
        пин.styleChanges[свойство].to = норм;
      }
      if (норм === '' || норм === пин.styleChanges[свойство].from) {
        delete пин.styleChanges[свойство];
      } else if (пин.isDraft) {
        пин.isDraft = false;
      }
      отправитьКомандуИзСайдбара({ action: 'setStyle', pinId: пин.id, prop: свойство, value: норм }, false);
      return;
    }
    const элемент = элементПина(пин);
    if (!элемент) return;
    if (!пин.inlineBefore) пин.inlineBefore = {};
    if (!пин.styleChanges) пин.styleChanges = {};

    const нормализованное = String(новоеЗначение ?? '').trim();

    if (!(свойство in пин.inlineBefore)) {
      пин.inlineBefore[свойство] = элемент.style.getPropertyValue(свойство).trim();
    }

    if (!(свойство in пин.styleChanges)) {
      const computed = getComputedStyle(элемент).getPropertyValue(свойство).trim();
      пин.styleChanges[свойство] = {
        from: пин.inlineBefore[свойство] || computed || '',
        to: нормализованное,
      };
    } else {
      пин.styleChanges[свойство].to = нормализованное;
    }

    if (нормализованное === '' || нормализованное === пин.styleChanges[свойство].from) {
      const исходное = пин.inlineBefore[свойство];
      if (исходное) {
        элемент.style.setProperty(свойство, исходное);
      } else {
        элемент.style.removeProperty(свойство);
      }
      delete пин.styleChanges[свойство];
    } else {
      if (пин.isDraft) {
        пин.isDraft = false;
        if (treeCtrl) treeCtrl.refresh();
      }
      if (состояние.previewMode === 'modified') {
        элемент.style.setProperty(свойство, нормализованное, 'important');
      }
    }

    сохранитьИОбновитьМост();
    обновитьПозицииМаркеров();
  }

  /** Сбрасывает одно свойство пина без полной перерисовки панели (для открытых поповеров). */
  function сброситьСвойствоПинаБезПерерисовки(пин, свойство) {
    if (IS_SIDEBAR) {
      if (пин.styleChanges) delete пин.styleChanges[свойство];
      отправитьКомандуИзСайдбара({ action: 'resetProp', pinId: пин.id, prop: свойство }, false);
      return;
    }
    const элемент = элементПина(пин);
    if (элемент && пин.styleChanges && (свойство in пин.styleChanges)) {
      const исходное = пин.inlineBefore ? пин.inlineBefore[свойство] : '';
      if (исходное) {
        элемент.style.setProperty(свойство, исходное);
      } else {
        элемент.style.removeProperty(свойство);
      }
    }
    if (пин.styleChanges) delete пин.styleChanges[свойство];
    сохранитьИОбновитьМост();
    обновитьПозицииМаркеров();
  }

  /** Сбрасывает одно конкретное свойство пина. */
  function сброситьСвойствоПина(пин, свойство) {
    сброситьСвойствоПинаБезПерерисовки(пин, свойство);
    отрисоватьПанель();
  }

  /** Сбрасывает все CSS-правки у пина (комментарий остаётся). */
  function сброситьВсеСтилиПина(пин) {
    if (IS_SIDEBAR) {
      отправитьКомандуИзСайдбара({ action: 'resetPin', pinId: пин.id }, true);
      return;
    }
    восстановитьСтилиПина(пин);
    пин.styleChanges = {};
    сохранитьИОбновитьМост();
    отрисоватьПанель();
    обновитьПозицииМаркеров();
  }

  /** Формирует чистый JSON-снимок для агента (MCP evaluate_script / копирование). */
  function построитьЭкспорт() {
    return {
      version: '0.2.0',
      url: location.href,
      title: document.title,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        scrollX: Math.round(window.scrollX),
        scrollY: Math.round(window.scrollY),
        devicePixelRatio: window.devicePixelRatio || 1,
      },
      pickerActive: состояние.pickerActive,
      overlayVisible: состояние.overlayVisible,
      previewMode: состояние.previewMode,
      selectedPinId: состояние.selectedPinId,
      applyRequested: состояние.applyRequested,
      applyRequestedAt: состояние.applyRequestedAt,
      lastCommand: состояние.lastCommand,
      updatedAt: new Date().toISOString(),
      pins: состояние.pins
        .filter((пин) => !пин.isDraft || пинИмеетПравки(пин))
        .map((пин) => {
        const элемент = элементПина(пин);
        const rect = элемент ? элемент.getBoundingClientRect() : null;
        return {
          id: пин.id,
          selector: пин.selector,
          comment: пин.comment || '',
          styleChanges: пин.styleChanges || {},
          element: {
            ...пин.meta,
            connected: Boolean(элемент),
            rect: rect
              ? {
                  x: Math.round(rect.left),
                  y: Math.round(rect.top),
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                  pageX: Math.round(rect.left + window.scrollX),
                  pageY: Math.round(rect.top + window.scrollY),
                }
              : null,
          },
          createdAt: пин.createdAt,
        };
      }),
    };
  }

  let saveTimer = null;
  /** Обновляет мост в DOM и планирует сохранение в browser.storage.local. */
  function сохранитьИОбновитьМост() {
    const данные = построитьЭкспорт();
    const json = JSON.stringify(данные, null, 2);

    if (!document.getElementById(BRIDGE_ID)) {
      (document.documentElement || document.head || document.body).appendChild(bridgeEl);
    }
    bridgeEl.textContent = json;
    const сохраняемыеПины = состояние.pins.filter((p) => !p.isDraft || пинИмеетПравки(p));
    bridgeEl.dataset.count = String(сохраняемыеПины.length);
    bridgeEl.dataset.picker = String(состояние.pickerActive);
    bridgeEl.dataset.overlay = String(состояние.overlayVisible);
    bridgeEl.dataset.preview = состояние.previewMode;
    bridgeEl.dataset.applyRequested = String(состояние.applyRequested);
    bridgeEl.dataset.updatedAt = данные.updatedAt;
    if (состояние.applyRequested) {
      document.documentElement.dataset.agentUiApply = '1';
      applySignalEl.setAttribute('data-agent-apply-signal', 'true');
      applySignalEl.classList.remove('hidden');
    } else {
      delete document.documentElement.dataset.agentUiApply;
      applySignalEl.removeAttribute('data-agent-apply-signal');
      applySignalEl.classList.add('hidden');
    }
    уведомитьСайдбар();

    try {
      api.runtime.sendMessage({
        type: 'UI_ANNOTATOR_BADGE',
        count: сохраняемыеПины.length,
        active: состояние.pickerActive,
      });
    } catch {
      // ignore
    }

    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const ключ = ключСтраницы();
        const дляСохранения = состояние.pins.filter((p) => !p.isDraft || пинИмеетПравки(p));
        if (дляСохранения.length === 0) {
          api.storage.local.remove(ключ);
        } else {
          api.storage.local.set({
            [ключ]: {
              nextPinId: состояние.nextPinId,
              pins: дляСохранения.map((пин) => ({
                id: пин.id,
                selector: пин.selector,
                meta: пин.meta,
                comment: пин.comment,
                styleChanges: пин.styleChanges,
                inlineBefore: пин.inlineBefore,
                createdAt: пин.createdAt,
              })),
            },
          });
        }
      } catch {
        // ignore storage errors
      }
    }, 200);
  }

  /** Применяет тему оформления и сохраняет её глобально в storage.local. */
  function применитьТему(themeId, сохранить = true) {
    const valid = ТЕМЫ_ОФОРМЛЕНИЯ.some((t) => t.id === themeId) ? themeId : 'slate';
    состояние.theme = valid;
    host.dataset.theme = valid;
    if (сохранить) сохранитьНастройки();
  }

  /** Загружает сохранённые настройки и пины для текущего URL. */
  async function загрузитьСостояние() {
    try {
      const настройки = await api.storage.local.get(SETTINGS_STORAGE_KEY);
      const сохранённыеНастройки = настройки ? настройки[SETTINGS_STORAGE_KEY] : null;
      if (сохранённыеНастройки) {
        if (сохранённыеНастройки.theme) применитьТему(сохранённыеНастройки.theme, false);
        if (сохранённыеНастройки.layout === 'studio' || сохранённыеНастройки.layout === 'cards') {
          состояние.layout = сохранённыеНастройки.layout;
          host.dataset.layout = состояние.layout;
        }
        if (typeof сохранённыеНастройки.treeOpen === 'boolean') {
          состояние.treeOpen = сохранённыеНастройки.treeOpen;
          if (treeCtrl) treeCtrl.setOpen(состояние.treeOpen);
        }
        if (сохранённыеНастройки.panelSize && typeof сохранённыеНастройки.panelSize === 'object') {
          const w = Number(сохранённыеНастройки.panelSize.width);
          const h = Number(сохранённыеНастройки.panelSize.height);
          состояние.panelSize = {
            width: Number.isFinite(w) && w >= 300 ? w : null,
            height: Number.isFinite(h) && h >= 260 ? h : null,
          };
        }
      }

      const ключ = ключСтраницы();
      const результат = await api.storage.local.get(ключ);
      const сохранённое = результат ? результат[ключ] : null;
      if (!сохранённое || !Array.isArray(сохранённое.pins)) return;

      состояние.nextPinId = Number(сохранённое.nextPinId) || 1;
      состояние.pins = сохранённое.pins
        .filter((сырой) => {
          const hasComment = Boolean((сырой.comment || '').trim());
          const hasStyles = сырой.styleChanges && Object.keys(сырой.styleChanges).length > 0;
          return hasComment || hasStyles;
        })
        .map((сырой) => {
          let элемент = null;
          try {
            элемент = document.querySelector(сырой.selector);
          } catch {
            элемент = null;
          }
          return {
            ...сырой,
            element: элемент,
            styleChanges: сырой.styleChanges || {},
            inlineBefore: сырой.inlineBefore || (элемент ? helper.прочитатьInlineСтили(элемент) : {}),
          };
        });

      for (const пин of состояние.pins) {
        применитьСтилиПина(пин);
      }

      if (состояние.pins.length > 0) {
        состояние.selectedPinId = состояние.pins[0].id;
        состояние.dockExpanded = true;
      }
    } catch {
      // ignore
    } finally {
      сохранитьИОбновитьМост();
      отрисоватьВсё();
    }
  }

  /**
   * Клик по элементу в дереве DOM: не плодит пустые блоки.
   * Если на узле уже есть пин — выбирает его; иначе переиспользует пустой черновик
   * (или создаёт один черновик, который станет настоящим блоком после первой правки/комментария).
   */
  function инспектироватьЭлементИзДерева(элемент) {
    if (!элемент || нашЭлемент(элемент)) return;

    const существующий = состояние.pins.find((p) => элементПина(p) === элемент);
    if (существующий) {
      удалитьПустыеЧерновики(существующий.id);
      состояние.selectedPinId = существующий.id;
      состояние.activeTab = 'edit';
      состояние.overlayVisible = true;
      состояние.dockExpanded = true;
      состояние.pickerActive = false;
      скрытьHover();
      сохранитьИОбновитьМост();
      отрисоватьВсё();
      return;
    }

    const активный = найтиПин(состояние.selectedPinId);
    if (активный && активный.isDraft && !пинИмеетПравки(активный)) {
      активный.element = элемент;
      активный.selector = helper.построитьСелектор(элемент);
      активный.meta = helper.метаданныеЭлемента(элемент);
      активный.inlineBefore = helper.прочитатьInlineСтили(элемент);
      активный.styleChanges = {};
      состояние.activeTab = 'edit';
      состояние.overlayVisible = true;
      состояние.dockExpanded = true;
      состояние.pickerActive = false;
      скрытьHover();
      поместитьПанельРядомСЭлементом(элемент);
      сохранитьИОбновитьМост();
      отрисоватьВсё();
      return;
    }

    удалитьПустыеЧерновики();
    const черновик = {
      id: состояние.nextPinId++,
      isDraft: true,
      selector: helper.построитьСелектор(элемент),
      meta: helper.метаданныеЭлемента(элемент),
      comment: '',
      styleChanges: {},
      inlineBefore: helper.прочитатьInlineСтили(элемент),
      element: элемент,
      createdAt: new Date().toISOString(),
    };
    состояние.pins.push(черновик);
    состояние.selectedPinId = черновик.id;
    состояние.activeTab = 'edit';
    состояние.overlayVisible = true;
    состояние.dockExpanded = true;
    состояние.pickerActive = false;
    скрытьHover();
    поместитьПанельРядомСЭлементом(элемент);
    сохранитьИОбновитьМост();
    отрисоватьВсё();
  }

  /** Создаёт новый пин (или фокусируется на существующем, если элемент уже отмечен). */
  function добавитьИлиВыбратьПин(элемент) {
    if (!элемент || нашЭлемент(элемент)) return;

    const существующий = состояние.pins.find((p) => элементПина(p) === элемент);
    if (существующий) {
      состояние.selectedPinId = существующий.id;
      состояние.activeTab = 'edit';
      состояние.overlayVisible = true;
      состояние.dockExpanded = true;
      состояние.pickerActive = false;
      скрытьHover();
      сохранитьИОбновитьМост();
      отрисоватьВсё();
      return;
    }

    const новыйПин = {
      id: состояние.nextPinId++,
      selector: helper.построитьСелектор(элемент),
      meta: helper.метаданныеЭлемента(элемент),
      comment: '',
      styleChanges: {},
      inlineBefore: helper.прочитатьInlineСтили(элемент),
      element: элемент,
      createdAt: new Date().toISOString(),
    };

    состояние.pins.push(новыйПин);
    состояние.selectedPinId = новыйПин.id;
    состояние.activeTab = 'edit';
    состояние.overlayVisible = true;
    состояние.dockExpanded = true;

    // Выключаем пикер после выбора, чтобы сразу удобно печатать комментарий и крутить слайдеры
    состояние.pickerActive = false;
    скрытьHover();

    поместитьПанельРядомСЭлементом(элемент);
    сохранитьИОбновитьМост();
    отрисоватьВсё();
  }

  /** Меняет элемент пина на родительский или дочерний. */
  function сменитьЭлементПина(пин, новыйЭлемент) {
    if (!пин || !новыйЭлемент || нашЭлемент(новыйЭлемент)) return;
    if (новыйЭлемент === document.documentElement) return;

    восстановитьСтилиПина(пин);
    пин.element = новыйЭлемент;
    пин.selector = helper.построитьСелектор(новыйЭлемент);
    пин.meta = helper.метаданныеЭлемента(новыйЭлемент);
    пин.inlineBefore = helper.прочитатьInlineСтили(новыйЭлемент);
    пин.styleChanges = {};

    поместитьПанельРядомСЭлементом(новыйЭлемент);
    сохранитьИОбновитьМост();
    отрисоватьВсё();
  }

  /** Удаляет пин и восстанавливает исходные стили. */
  function удалитьПин(id) {
    if (IS_SIDEBAR) {
      отправитьКомандуИзСайдбара({ action: 'deletePin', pinId: id }, true);
      return;
    }
    const индекс = состояние.pins.findIndex((p) => p.id === id);
    if (индекс === -1) return;
    const пин = состояние.pins[индекс];
    восстановитьСтилиПина(пин);
    состояние.pins.splice(индекс, 1);

    if (состояние.selectedPinId === id) {
      состояние.selectedPinId = состояние.pins.length > 0 ? состояние.pins[состояние.pins.length - 1].id : null;
    }

    сохранитьИОбновитьМост();
    отрисоватьВсё();
  }

  /** Отправляет сигнал AI-агенту о готовности правок к применению. */
  function запроситьПрименениеУАгента() {
    if (IS_SIDEBAR) {
      состояние.applyRequested = true;
      состояние.applyRequestedAt = new Date().toISOString();
      отправитьКомандуИзСайдбара({ action: 'requestApply' }, true);
      показатьУведомление('Сигнал «Применить» отправлен агенту ✓');
      return;
    }
    состояние.applyRequested = true;
    состояние.applyRequestedAt = new Date().toISOString();
    сохранитьИОбновитьМост();
    отрисоватьВсё();
    показатьУведомление('Сигнал «Применить» отправлен агенту ✓');
  }

  /** Очищает все пины. */
  function очиститьВсеПины(восстанавливатьСтили = true) {
    if (IS_SIDEBAR) {
      отправитьКомандуИзСайдбара({ action: 'clearAll', restoreStyles: восстанавливатьСтили }, true);
      return;
    }
    if (восстанавливатьСтили) {
      for (const пин of состояние.pins) {
        восстановитьСтилиПина(пин);
      }
    }
    состояние.pins = [];
    состояние.selectedPinId = null;
    состояние.nextPinId = 1;
    состояние.previewMode = 'modified';
    состояние.applyRequested = false;
    состояние.applyRequestedAt = null;
    сохранитьИОбновитьМост();
    отрисоватьВсё();
  }

  /** Размещает панель с правого края экрана (не мешая левому дереву DOM). */
  function поместитьПанельРядомСЭлементом() {
    if (состояние.panelPos.x !== null && состояние.panelPos.y !== null) return;
    const panelWidth = 340;
    const margin = 16;
    состояние.panelPos = {
      x: Math.round(Math.max(margin, window.innerWidth - panelWidth - margin)),
      y: margin,
    };
  }

  /** Показывает рамку подсветки на любом элементе (и для пикера, и для наведения в дереве DOM). */
  function показатьПодсветкуЭлемента(элемент) {
    if (!состояние.overlayVisible || !элемент || нашЭлемент(элемент)) {
      скрытьHover();
      return;
    }
    const rect = элемент.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      скрытьHover();
      return;
    }

    состояние.hoveredElement = элемент;
    hoverBox.style.left = `${rect.left}px`;
    hoverBox.style.top = `${rect.top}px`;
    hoverBox.style.width = `${rect.width}px`;
    hoverBox.style.height = `${rect.height}px`;
    const computedRadius = getComputedStyle(элемент).borderRadius;
    hoverBox.style.borderRadius = computedRadius || '3px';
    hoverBox.classList.remove('hidden');

    const подпись = `${helper.краткаяПодписьЭлемента(элемент)} · ${Math.round(rect.width)}×${Math.round(rect.height)}`;
    hoverLabel.textContent = подпись;
    hoverLabel.style.left = `${Math.max(4, Math.min(rect.left, window.innerWidth - 260))}px`;
    const labelTop = rect.top >= 26 ? rect.top - 24 : Math.min(window.innerHeight - 24, rect.bottom + 4);
    hoverLabel.style.top = `${labelTop}px`;
    hoverLabel.classList.remove('hidden');
  }

  /** Обновляет подсветку наведения при активном пикере. */
  function обновитьHover(элемент) {
    if (!состояние.pickerActive) return;
    показатьПодсветкуЭлемента(элемент);
  }

  function скрытьHover() {
    состояние.hoveredElement = null;
    hoverBox.classList.add('hidden');
    hoverLabel.classList.add('hidden');
  }

  /** Перерисовывает рамки и номерные бейджи #1, #2... над выделенными блоками. */
  function обновитьПозицииМаркеров() {
    pinLayer.textContent = '';
    if (!состояние.overlayVisible) return;

    for (const пин of состояние.pins) {
      const элемент = элементПина(пин);
      if (!элемент) continue;
      const rect = элемент.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;

      const selected = пин.id === состояние.selectedPinId;
      const isEmptyDraft = Boolean(пин.isDraft && !пинИмеетПравки(пин));
      if (isEmptyDraft && !selected) continue;
      const hasDiff = Object.keys(пин.styleChanges || {}).length > 0;

      const outline = el('div', `pin-outline${selected ? ' selected' : ''}`);
      outline.style.left = `${rect.left}px`;
      outline.style.top = `${rect.top}px`;
      outline.style.width = `${rect.width}px`;
      outline.style.height = `${rect.height}px`;
      const computedRadius = getComputedStyle(элемент).borderRadius;
      if (computedRadius) outline.style.borderRadius = computedRadius;
      pinLayer.appendChild(outline);

      if (isEmptyDraft) continue;

      const badge = el('div', `pin-badge${selected ? ' selected' : ''}${hasDiff ? ' has-diff' : ''}`, String(пин.id));
      const bx = Math.max(14, Math.min(rect.left + 8, window.innerWidth - 14));
      const by = Math.max(14, Math.min(rect.top, window.innerHeight - 14));
      badge.style.left = `${bx}px`;
      badge.style.top = `${by}px`;
      badge.title = пин.comment ? `#${пин.id}: ${пин.comment}` : `#${пин.id}: ${пин.selector}`;
      badge.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        состояние.selectedPinId = пин.id;
        состояние.activeTab = 'edit';
        отрисоватьВсё();
      });
      pinLayer.appendChild(badge);
    }
  }

  /** Копирует JSON правок в буфер обмена. */
  async function скопироватьJSON() {
    const текст = JSON.stringify(построитьЭкспорт(), null, 2);
    try {
      await navigator.clipboard.writeText(текст);
      показатьУведомление('JSON скопирован для агента');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = текст;
      textarea.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      показатьУведомление('JSON скопирован для агента');
    }
  }

  /** Скачивает JSON-файл с правками. */
  function скачатьJSON() {
    const текст = JSON.stringify(построитьЭкспорт(), null, 2);
    const blob = new Blob([текст], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ui-feedback-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    показатьУведомление('JSON сохранён в файл');
  }

  /** Отрисовывает компактный док в правом нижнем углу (скрывается, когда открыт Firefox Sidebar). */
  function отрисоватьДок() {
    const показыватьДок =
      !IS_SIDEBAR &&
      !состояние.sidebarOpen &&
      состояние.overlayVisible &&
      (состояние.pickerActive || состояние.pins.length > 0 || состояние.dockExpanded);

    if (!показыватьДок) {
      dockEl.classList.add('hidden');
      return;
    }

    dockEl.classList.remove('hidden');
    dockEl.textContent = '';

    const btnPick = el(
      'button',
      `btn btn-pick-bright${состояние.pickerActive ? ' active' : ''}`,
      состояние.pickerActive ? '● Выбираю… (Esc)' : '+ Выбрать блок'
    );
    btnPick.addEventListener('click', () => переключательПикера());
    dockEl.appendChild(btnPick);

    if (состояние.pins.some((p) => пинИмеетПравки(p))) {
      const btnApply = el(
        'button',
        `btn btn-apply-agent${состояние.applyRequested ? ' pending' : ''}`,
        состояние.applyRequested ? '⏳ Жду агента…' : '✓ Применить'
      );
      btnApply.title = 'Отправить AI-агенту сигнал считать и применить правки';
      btnApply.addEventListener('click', () => запроситьПрименениеУАгента());
      dockEl.appendChild(btnApply);
    }

    if (состояние.pins.length > 0) {
      const btnList = el('button', 'btn btn-accent', `Правки: ${состояние.pins.length}`);
      btnList.addEventListener('click', () => {
        if (!состояние.selectedPinId && состояние.pins.length > 0) {
          состояние.selectedPinId = состояние.pins[0].id;
        }
        состояние.activeTab = состояние.activeTab === 'list' ? 'edit' : 'list';
        состояние.dockExpanded = true;
        отрисоватьПанель();
      });
      dockEl.appendChild(btnList);

      const btnPreview = el(
        'button',
        'btn',
        состояние.previewMode === 'original' ? 'Показ: ДО' : 'Показ: ПОСЛЕ'
      );
      btnPreview.title = 'Переключить просмотр страницы ДО / ПОСЛЕ твоих правок';
      btnPreview.addEventListener('click', () => {
        состояние.previewMode = состояние.previewMode === 'original' ? 'modified' : 'original';
        for (const пин of состояние.pins) применитьСтилиПина(пин);
        сохранитьИОбновитьМост();
        отрисоватьВсё();
      });
      dockEl.appendChild(btnPreview);

      const btnCopy = el('button', 'btn', 'Копировать');
      btnCopy.title = 'Скопировать JSON со всеми правками';
      btnCopy.addEventListener('click', () => скопироватьJSON());
      dockEl.appendChild(btnCopy);
    }

    const btnSettings = el('button', `btn btn-icon${состояние.activeTab === 'settings' ? ' btn-primary' : ''}`, '⚙');
    btnSettings.title = 'Настройки и темы оформления';
    btnSettings.addEventListener('click', () => {
      состояние.activeTab = состояние.activeTab === 'settings' ? 'edit' : 'settings';
      состояние.dockExpanded = true;
      состояние.overlayVisible = true;
      отрисоватьВсё();
    });
    dockEl.appendChild(btnSettings);

    const btnHide = el('button', 'btn btn-icon', '✕');
    btnHide.title = 'Скрыть панель и метки (Alt+Shift+H)';
    btnHide.addEventListener('click', () => {
      состояние.overlayVisible = false;
      состояние.pickerActive = false;
      скрытьHover();
      сохранитьИОбновитьМост();
      отрисоватьВсё();
    });
    dockEl.appendChild(btnHide);
  }

  /** Создаёт строку контроля одного CSS-свойства. */
  function создатьКонтролСвойства(пин, элемент, контрол) {
    const computed = прочитатьСтили(элемент);
    const prop = контрол.prop;
    const isChanged = Boolean(пин.styleChanges && prop in пин.styleChanges);
    const текущееЗначение = isChanged
      ? пин.styleChanges[prop].to
      : computed.getPropertyValue(prop).trim();

    const row = el('div', 'control-row');
    const label = el('span', `control-label${isChanged ? ' changed' : ''}`);
    label.title = контрол.label;
    label.title = `${контрол.label} (${prop})`;
    if (isChanged) label.appendChild(el('span', 'changed-dot'));
    label.appendChild(document.createTextNode(контрол.label));

    const actions = el('div', 'control-actions');
    if (контрол.type === 'sides') {
      const ключ = `${пин.id}:${prop}`;
      const раскрыто = Boolean(состояние.expandedSides[ключ]);
      const btnSplit = el('button', `btn btn-sm btn-icon${раскрыто ? ' btn-primary' : ''}`, '⊞');
      btnSplit.title = раскрыто ? 'Свернуть к общему значению' : 'Развернуть по 4 углам / сторонам';
      btnSplit.addEventListener('click', () => {
        состояние.expandedSides[ключ] = !раскрыто;
        отрисоватьПанель();
      });
      actions.appendChild(btnSplit);
    }
    if (isChanged) {
      const btnReset = el('button', 'btn btn-sm btn-icon', '↺');
      btnReset.title = `Сбросить ${prop}`;
      btnReset.addEventListener('click', () => сброситьСвойствоПина(пин, prop));
      actions.appendChild(btnReset);
    }

    // Поле количества колонок/строк со стрелками вверх/вниз + строка CSS-шаблона
    if (контрол.type === 'grid-template') {
      const top = el('div', 'control-top');
      top.append(label, actions);
      row.appendChild(top);

      // Определяем текущее количество треков из repeat(N, ...) или из списка вычисленных треков
      const repeatMatch = String(текущееЗначение || '').match(/repeat\(\s*(\d+)\s*,/i);
      const trackCount = repeatMatch
        ? Math.max(1, parseInt(repeatMatch[1], 10))
        : (текущееЗначение && текущееЗначение !== 'none'
            ? текущееЗначение.trim().split(/\s+/).filter(Boolean).length
            : 1);

      const line = el('div', 'grid-stepper-row');
      const stepper = el('div', 'grid-stepper');
      stepper.title = `${контрол.countLabel} (стрелки ↑ / ↓ или ввод числа)`;

      const numInp = el('input');
      numInp.type = 'number';
      numInp.min = '1';
      numInp.max = '24';
      numInp.value = String(trackCount);

      const btnsCol = el('div', 'grid-stepper-btns');
      const btnUp = el('button', '', '▲');
      btnUp.type = 'button';
      btnUp.title = 'Увеличить';
      const btnDown = el('button', '', '▼');
      btnDown.type = 'button';
      btnDown.title = 'Уменьшить';
      btnsCol.append(btnUp, btnDown);
      stepper.append(numInp, btnsCol);

      const textInp = el('input', 'text-input');
      textInp.type = 'text';
      textInp.style.flex = '1';
      textInp.style.minWidth = '0';
      textInp.value = текущееЗначение;

      const applyCount = (rawCount) => {
        const n = Math.max(1, Math.min(24, parseInt(rawCount, 10) || 1));
        const unit = контрол.trackUnit || '1fr';
        const cssVal = n === 1 ? unit : `repeat(${n}, ${unit})`;
        numInp.value = String(n);
        textInp.value = cssVal;
        установитьСвойствоПина(пин, prop, cssVal);
        отрисоватьПанель();
      };

      btnUp.addEventListener('click', () => applyCount((parseInt(numInp.value, 10) || 1) + 1));
      btnDown.addEventListener('click', () => applyCount((parseInt(numInp.value, 10) || 1) - 1));
      numInp.addEventListener('change', () => applyCount(numInp.value));
      numInp.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          applyCount((parseInt(numInp.value, 10) || 1) + 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          applyCount((parseInt(numInp.value, 10) || 1) - 1);
        }
      });

      textInp.addEventListener('change', () => {
        установитьСвойствоПина(пин, prop, textInp.value.trim());
        отрисоватьПанель();
      });

      line.append(stepper, textInp);
      row.appendChild(line);
      return row;
    }

    // Длинные текстовые поля оставляем на двух строках (удобнее вводить repeat(3, 1fr))
    if (контрол.type === 'text') {
      const top = el('div', 'control-top');
      top.append(label, actions);
      row.appendChild(top);
      const inp = el('input', 'text-input');
      inp.type = 'text';
      inp.style.width = '100%';
      inp.value = текущееЗначение;
      inp.addEventListener('change', () => {
        установитьСвойствоПина(пин, prop, inp.value.trim());
        отрисоватьПанель();
      });
      row.appendChild(inp);
      if (Array.isArray(контрол.presets) && контрол.presets.length > 0) {
        const chips = el('div', 'preset-chips');
        for (const preset of контрол.presets) {
          const btn = el('button', 'btn btn-sm', preset.label);
          btn.title = preset.value;
          btn.addEventListener('click', () => {
            установитьСвойствоПина(пин, prop, preset.value);
            отрисоватьПанель();
          });
          chips.appendChild(btn);
        }
        row.appendChild(chips);
      }
      return row;
    }

    // Компактная однострочная раскладка: [Название] [контрол] [значение] [⊞/↺]
    const inline = el('div', 'control-inline');
    inline.appendChild(label);
    row.appendChild(inline);

    if (контрол.type === 'color') {
      if (colorPicker) {
        const isBackground = prop === 'background-color';
        const currentBgImage = isBackground
          ? (пин.styleChanges && 'background-image' in пин.styleChanges
              ? пин.styleChanges['background-image'].to
              : computed.getPropertyValue('background-image').trim())
          : '';
        const hasBgGradient = isBackground && Boolean(colorPicker.parseGradient(currentBgImage));
        const cp = colorPicker.createColorField({
          shadowRoot: shadow,
          value: текущееЗначение,
          allowGradient: isBackground,
          gradientValue: hasBgGradient ? currentBgImage : null,
          onInput: (cssColor) => {
            if (isBackground && пин.styleChanges && 'background-image' in пин.styleChanges) {
              сброситьСвойствоПинаБезПерерисовки(пин, 'background-image');
            }
            установитьСвойствоПина(пин, prop, cssColor);
            обновитьМеткуИзменения(label, inline, пин, prop);
          },
          onCommit: (cssColor) => {
            if (isBackground && пин.styleChanges && 'background-image' in пин.styleChanges) {
              сброситьСвойствоПинаБезПерерисовки(пин, 'background-image');
            }
            установитьСвойствоПина(пин, prop, cssColor);
            обновитьБлокDiffВПанели(пин);
          },
          onGradientInput: (cssGrad) => {
            установитьСвойствоПина(пин, 'background-image', cssGrad);
            label.classList.add('changed');
            if (!label.querySelector('.changed-dot')) {
              label.insertBefore(el('span', 'changed-dot'), label.firstChild);
            }
          },
          onGradientCommit: (cssGrad) => {
            установитьСвойствоПина(пин, 'background-image', cssGrad);
            обновитьБлокDiffВПанели(пин);
          },
        });
        inline.append(cp.root, actions);
        return row;
      }
      const colorInput = el('input', 'color-input');
      colorInput.type = 'color';
      colorInput.value = helper.цветВHex(текущееЗначение);
      const textInput = el('input', 'text-input');
      textInput.type = 'text';
      textInput.style.flex = '1';
      textInput.style.minWidth = '0';
      textInput.value = текущееЗначение;
      colorInput.addEventListener('input', () => {
        textInput.value = colorInput.value;
        установитьСвойствоПина(пин, prop, colorInput.value);
        обновитьМеткуИзменения(label, inline, пин, prop);
      });
      textInput.addEventListener('change', () => {
        установитьСвойствоПина(пин, prop, textInput.value);
        отрисоватьПанель();
      });
      inline.append(colorInput, textInput, actions);
      return row;
    }

    if (контрол.type === 'select') {
      const select = el('select', 'select-input');
      select.style.flex = '1';
      select.style.minWidth = '0';
      for (const opt of контрол.options) {
        const o = el('option', '', opt);
        o.value = opt;
        if (String(текущееЗначение) === opt) o.selected = true;
        select.appendChild(o);
      }
      select.addEventListener('change', () => {
        установитьСвойствоПина(пин, prop, select.value);
        отрисоватьПанель();
      });
      inline.append(select, actions);
      return row;
    }

    if (контрол.type === 'number') {
      const numVal = parseFloat(текущееЗначение);
      const range = el('input', 'range-input');
      range.type = 'range';
      range.min = String(контрол.min);
      range.max = String(контрол.max);
      range.step = String(контрол.step);
      range.value = String(Number.isFinite(numVal) ? numVal : 1);

      const text = el('input', 'text-input num');
      text.type = 'text';
      text.value = Number.isFinite(numVal) ? String(numVal) : текущееЗначение;

      range.addEventListener('input', () => {
        text.value = range.value;
        установитьСвойствоПина(пин, prop, range.value);
        обновитьМеткуИзменения(label, inline, пин, prop);
        обновитьБлокDiffВПанели(пин);
      });
      text.addEventListener('change', () => {
        установитьСвойствоПина(пин, prop, text.value);
        отрисоватьПанель();
      });

      inline.append(range, text, actions);
      return row;
    }

    // length или sides
    const разбор = helper.разобратьЧислоИЕдиницу(текущееЗначение, контрол.unit || 'px');
    const единица = разбор.isSpecial ? контрол.unit || 'px' : разбор.unit;

    const range = el('input', 'range-input');
    range.type = 'range';
    range.min = String(контрол.min ?? 0);
    range.max = String(контрол.max ?? 200);
    range.step = String(контрол.step ?? 1);
    range.value = String(Math.max(контрол.min ?? 0, Math.min(контрол.max ?? 200, разбор.num || 0)));

    const text = el('input', 'text-input num');
    text.type = 'text';
    text.value = текущееЗначение || `0${единица}`;

    range.addEventListener('input', () => {
      const value = `${range.value}${единица}`;
      text.value = value;
      установитьСвойствоПина(пин, prop, value);
      обновитьМеткуИзменения(label, inline, пин, prop);
      обновитьБлокDiffВПанели(пин);
    });
    text.addEventListener('change', () => {
      let v = text.value.trim();
      if (/^-?\d+(\.\d+)?$/.test(v)) v += контрол.unit || 'px';
      установитьСвойствоПина(пин, prop, v);
      отрисоватьПанель();
    });

    inline.append(range, text, actions);

    // Честная подсказка для font-size, если дочерние теги задают свой размер и не наследуют родительский
    if (prop === 'font-size' && (элемент._isVirtual || helper.найтиВложенныеПеребивающиеFontSize)) {
      const перебивающие = элемент._isVirtual
        ? (элемент._overridingFonts || [])
        : helper.найтиВложенныеПеребивающиеFontSize(элемент);
      if (перебивающие.length > 0) {
        const hint = el('div', 'font-hint');
        hint.appendChild(
          el(
            'div',
            '',
            `У вложенных элементов задан свой font-size — они не наследуют размер этого контейнера. Выбери нужный текст:`
          )
        );
        const chips = el('div', 'preset-chips');
        for (const item of перебивающие) {
          const btn = el('button', 'btn btn-sm', `${item.label} (${item.fontSize})`);
          btn.title = 'Переключить выбор на этот вложенный элемент';
          btn.addEventListener('click', () => {
            if (IS_SIDEBAR && item.selector) {
              отправитьКомандуИзСайдбара({ action: 'selectSelector', pinId: пин.id, selector: item.selector }, true);
            } else if (item.element) {
              сменитьЭлементПина(пин, item.element);
            }
          });
          chips.appendChild(btn);
        }
        hint.appendChild(chips);
        row.appendChild(hint);
      }
    }

    if (контрол.type === 'sides' && состояние.expandedSides[`${пин.id}:${prop}`]) {
      const grid = el('div', 'sides-grid');
      for (const sub of контрол.subProps) {
        const subChanged = Boolean(пин.styleChanges && sub.prop in пин.styleChanges);
        const subVal = subChanged
          ? пин.styleChanges[sub.prop].to
          : computed.getPropertyValue(sub.prop).trim();

        const cell = el('div', 'side-cell');
        cell.appendChild(el('span', '', sub.label));
        const input = el('input', 'text-input');
        input.type = 'text';
        input.value = subVal;
        input.title = sub.prop;
        if (subChanged) input.style.borderColor = '#22c55e';
        input.addEventListener('change', () => {
          let v = input.value.trim();
          if (/^-?\d+(\.\d+)?$/.test(v)) v += 'px';
          установитьСвойствоПина(пин, sub.prop, v);
          отрисоватьПанель();
        });
        cell.appendChild(input);
        grid.appendChild(cell);
      }
      row.appendChild(grid);
    }

    return row;
  }

  /** Быстро помечает label зелёным при движении ползунка, не перерисовывая весь DOM (чтобы не терять фокус ползунка). */
  function обновитьМеткуИзменения(label, _top, пин, prop) {
    const changed = Boolean(пин.styleChanges && prop in пин.styleChanges);
    label.classList.toggle('changed', changed);
    const hasDot = Boolean(label.querySelector('.changed-dot'));
    if (changed && !hasDot) {
      label.insertBefore(el('span', 'changed-dot'), label.firstChild);
    } else if (!changed && hasDot) {
      label.querySelector('.changed-dot').remove();
    }
  }

  /** Перерисовывает секцию "Изменения" без сброса фокуса и без прыжков прокрутки. */
  function обновитьБлокDiffВПанели(пин) {
    const body = panelEl.querySelector('.panel-body');
    if (!body) return;
    const prevGroup = body.querySelector('.diff-group');
    const prevScroll = prevGroup ? (prevGroup.querySelector('.diff-summary')?.scrollTop || 0) : 0;
    const newGroup = создатьБлокDiff(пин);
    if (prevGroup) {
      prevGroup.replaceWith(newGroup);
    } else {
      const commentBox = body.querySelector('.comment-box');
      if (commentBox && commentBox.nextSibling) {
        body.insertBefore(newGroup, commentBox.nextSibling);
      } else {
        body.insertBefore(newGroup, body.firstChild);
      }
    }
    const newScrollEl = newGroup.querySelector('.diff-summary');
    if (newScrollEl) newScrollEl.scrollTop = prevScroll;
  }

  /** Создаёт сворачиваемую прокручиваемую секцию "Изменения". */
  function создатьБлокDiff(пин) {
    const keys = Object.keys(пин.styleChanges || {});
    const group = el('div', 'group diff-group');
    const collapsed = Boolean(состояние.collapsedGroups['diff']);

    const header = el('button', 'group-header');
    header.type = 'button';
    const titleSpan = el('span', '');
    titleSpan.appendChild(document.createTextNode('Изменения'));
    if (keys.length > 0) {
      titleSpan.appendChild(el('span', 'diff-count-badge', String(keys.length)));
    }
    header.appendChild(titleSpan);
    header.appendChild(el('span', '', collapsed ? '▸' : '▾'));
    header.addEventListener('click', () => {
      состояние.collapsedGroups['diff'] = !collapsed;
      обновитьБлокDiffВПанели(пин);
    });
    group.appendChild(header);

    if (!collapsed) {
      const diffBox = el('div', 'diff-summary');
      if (keys.length === 0) {
        diffBox.appendChild(el('div', 'diff-empty', 'Пока нет изменённых стилей'));
      } else {
        for (const prop of keys) {
          const diff = пин.styleChanges[prop];
          const row = el('div', 'diff-row');
          const left = el('span', '', `${prop}: `);
          left.style.overflow = 'hidden';
          left.style.textOverflow = 'ellipsis';
          left.appendChild(el('span', 'diff-from', diff.from || '—'));
          left.appendChild(document.createTextNode(' → '));
          left.appendChild(el('span', 'diff-to', diff.to));
          row.appendChild(left);

          const rm = el('button', 'btn btn-sm btn-icon', '×');
          rm.title = `Убрать правку ${prop}`;
          rm.addEventListener('click', () => сброситьСвойствоПина(пин, prop));
          row.appendChild(rm);
          diffBox.appendChild(row);
        }
      }
      group.appendChild(diffBox);
    }

    return group;
  }

  /** Отрисовывает содержимое вкладки "Правки". */
  function отрисоватьВкладкуПравки(body, пин) {
    if (!пин) {
      body.appendChild(el('div', 'empty-state', 'Выдели блок на странице кнопкой «+ Выбрать блок» или Alt+Shift+E.'));
      return;
    }

    const элемент = элементПина(пин);

    // Поле комментария
    const commentBox = el('div', 'comment-box');
    const lbl = el('label', '', `Комментарий для агента (блок #${пин.id})`);
    const textarea = el('textarea', 'comment-input');
    textarea.placeholder = 'Например: сделай углы мягче, убери лишний отступ сверху и выровняй текст...';
    textarea.value = пин.comment || '';
    textarea.addEventListener('input', () => {
      пин.comment = textarea.value;
      if (пин.isDraft && пинИмеетПравки(пин)) {
        пин.isDraft = false;
        if (treeCtrl) treeCtrl.refresh();
      }
      if (IS_SIDEBAR) {
        отправитьКомандуИзСайдбара({ action: 'setComment', pinId: пин.id, value: textarea.value }, false);
      } else {
        сохранитьИОбновитьМост();
      }
    });
    commentBox.appendChild(lbl);
    commentBox.appendChild(textarea);
    body.appendChild(commentBox);

    if (!элемент) {
      body.appendChild(el('div', 'empty-state', 'Элемент сейчас отсутствует в DOM. Попробуй обновить страницу или выбрать его заново.'));
      return;
    }

    // Сворачиваемая и прокручиваемая секция "Изменения" (всегда на месте, чтобы не прыгал скролл)
    body.appendChild(создатьБлокDiff(пин));

    // Автоматическая секция сетки Flexbox / Grid (показывается только если задана на элементе)
    const displayVal = прочитатьСтили(элемент).display;
    const isFlex = displayVal === 'flex' || displayVal === 'inline-flex';
    const isGrid = displayVal === 'grid' || displayVal === 'inline-grid';

    // Автоматическая секция для дочернего элемента Flex / Grid (проверяем display родителя)
    const parentEl = элемент._isVirtual ? null : элемент.parentElement;
    const parentDisplay = элемент._isVirtual ? (элемент._parentDisplay || '') : (parentEl ? getComputedStyle(parentEl).display : '');
    const isFlexItem = parentDisplay === 'flex' || parentDisplay === 'inline-flex';
    const isGridItem = parentDisplay === 'grid' || parentDisplay === 'inline-grid';

    // Группы MVP-стилей
    for (const группа of helper.ГРУППЫ_СТИЛЕЙ) {
      const box = el('div', 'group');
      const collapsed = Boolean(состояние.collapsedGroups[группа.id]);
      const header = el('button', 'group-header');
      header.appendChild(el('span', '', группа.title));
      header.appendChild(el('span', '', collapsed ? '▸' : '▾'));
      header.addEventListener('click', () => {
        состояние.collapsedGroups[группа.id] = !collapsed;
        отрисоватьПанель();
      });
      box.appendChild(header);

      if (!collapsed) {
        const content = el('div', 'group-content');
        for (const контрол of группа.controls) {
          content.appendChild(создатьКонтролСвойства(пин, элемент, контрол));
        }
        box.appendChild(content);
      }
      body.appendChild(box);

      // Сразу после «Отступы и углы» показываем настройки Flexbox/Grid (контейнера и/или элемента)
      if (группа.id === 'spacing-radius' && (isFlex || isGrid || isFlexItem || isGridItem)) {
        if (isFlex || isGrid) {
          const layoutId = isGrid ? 'layout-grid' : 'layout-flex';
          const layoutTitle = isGrid ? 'Сетка (Grid)' : 'Сетка (Flexbox)';
          const layoutControls = isGrid ? helper.КОНТРОЛЫ_GRID : helper.КОНТРОЛЫ_FLEX;

          const lBox = el('div', 'group');
          const lCollapsed = Boolean(состояние.collapsedGroups[layoutId]);
          const lHeader = el('button', 'group-header');
          const titleSpan = el('span', '', layoutTitle);
          titleSpan.appendChild(el('span', 'group-badge', displayVal));
          lHeader.appendChild(titleSpan);
          lHeader.appendChild(el('span', '', lCollapsed ? '▸' : '▾'));
          lHeader.addEventListener('click', () => {
            состояние.collapsedGroups[layoutId] = !lCollapsed;
            отрисоватьПанель();
          });
          lBox.appendChild(lHeader);

          if (!lCollapsed) {
            const lContent = el('div', 'group-content');
            for (const контрол of layoutControls) {
              lContent.appendChild(создатьКонтролСвойства(пин, элемент, контрол));
            }
            lBox.appendChild(lContent);
          }
          body.appendChild(lBox);
        }

        if (isFlexItem || isGridItem) {
          const itemId = isGridItem ? 'layout-grid-item' : 'layout-flex-item';
          const itemTitle = isGridItem ? 'Элемент в Grid' : 'Элемент во Flex';
          const itemControls = isGridItem ? helper.КОНТРОЛЫ_GRID_ITEM : helper.КОНТРОЛЫ_FLEX_ITEM;

          const iBox = el('div', 'group');
          const iCollapsed = Boolean(состояние.collapsedGroups[itemId]);
          const iHeader = el('button', 'group-header');
          const iTitleSpan = el('span', '', itemTitle);
          iTitleSpan.appendChild(el('span', 'group-badge', isGridItem ? 'grid-item' : 'flex-item'));
          iHeader.appendChild(iTitleSpan);
          iHeader.appendChild(el('span', '', iCollapsed ? '▸' : '▾'));
          iHeader.addEventListener('click', () => {
            состояние.collapsedGroups[itemId] = !iCollapsed;
            отрисоватьПанель();
          });
          iBox.appendChild(iHeader);

          if (!iCollapsed) {
            const iContent = el('div', 'group-content');
            for (const контрол of itemControls) {
              iContent.appendChild(создатьКонтролСвойства(пин, элемент, контрол));
            }
            iBox.appendChild(iContent);
          }
          body.appendChild(iBox);
        }
      }
    }

    // Многослойный конструктор теней (box-shadow) — всегда доступен
    if (shadowEditor) {
      const shBox = el('div', 'group');
      const shCollapsed = Boolean(состояние.collapsedGroups['box-shadow']);
      const shChanged = Boolean(пин.styleChanges && 'box-shadow' in пин.styleChanges);
      const shHeader = el('button', 'group-header');
      const shTitle = el('span', '', 'Тень блока (box-shadow)');
      if (shChanged) shTitle.style.color = '#4ade80';
      shHeader.appendChild(shTitle);
      shHeader.appendChild(el('span', '', shCollapsed ? '▸' : '▾'));
      shHeader.addEventListener('click', () => {
        состояние.collapsedGroups['box-shadow'] = !shCollapsed;
        отрисоватьПанель();
      });
      shBox.appendChild(shHeader);

      if (!shCollapsed) {
        const shContent = el('div', 'group-content');
        const currentShadow = shChanged
          ? пин.styleChanges['box-shadow'].to
          : прочитатьСтили(элемент).boxShadow;
        const editorEl = shadowEditor.createEditor({
          shadowRoot: shadow,
          initialValue: currentShadow,
          onChange: (cssVal) => {
            установитьСвойствоПина(пин, 'box-shadow', cssVal);
            shTitle.style.color = пин.styleChanges && 'box-shadow' in пин.styleChanges ? '#4ade80' : '';
          },
          onCommit: (cssVal) => {
            установитьСвойствоПина(пин, 'box-shadow', cssVal);
            shTitle.style.color = пин.styleChanges && 'box-shadow' in пин.styleChanges ? '#4ade80' : '';
            обновитьБлокDiffВПанели(пин);
          },
        });
        shContent.appendChild(editorEl);
        shBox.appendChild(shContent);
      }
      body.appendChild(shBox);
    }

    // Дополнительная секция: реально заданные на странице CSS-свойства
    const pageBox = el('div', 'group');
    const pageHeader = el('button', 'group-header');
    pageHeader.appendChild(el('span', '', 'Заданные на странице стили'));
    pageHeader.appendChild(el('span', '', состояние.showPageStyles ? '▾' : '▸'));
    pageHeader.addEventListener('click', () => {
      состояние.showPageStyles = !состояние.showPageStyles;
      отрисоватьПанель();
    });
    pageBox.appendChild(pageHeader);

    if (состояние.showPageStyles) {
      const content = el('div', 'group-content');
      const заданные = элемент._isVirtual
        ? (элемент._pageStyles || [])
        : helper.получитьЗаданныеСтилиЭлемента(элемент, пин.inlineBefore);
      if (заданные.length === 0) {
        content.appendChild(el('div', 'pin-item-meta', 'Дополнительных локальных CSS-правил не найдено.'));
      } else {
        for (const запись of заданные.slice(0, 40)) {
          const isChanged = Boolean(пин.styleChanges && запись.prop in пин.styleChanges);
          const row = el('div', 'page-style-row');
          const propSpan = el('span', 'page-style-prop', запись.prop);
          propSpan.title = `${запись.prop} (${запись.source})`;
          if (isChanged) propSpan.style.color = '#4ade80';

          const inp = el('input', 'text-input');
          inp.type = 'text';
          inp.value = isChanged ? пин.styleChanges[запись.prop].to : запись.value;
          if (isChanged) inp.style.borderColor = '#22c55e';
          inp.addEventListener('change', () => {
            установитьСвойствоПина(пин, запись.prop, inp.value);
            отрисоватьПанель();
          });

          row.appendChild(propSpan);
          row.appendChild(inp);
          content.appendChild(row);
        }
      }
      pageBox.appendChild(content);
    }
    body.appendChild(pageBox);
  }

  /** Отрисовывает вкладку списка всех пинов. */
  function отрисоватьВкладкуСписок(body) {
    const реальныеПины = состояние.pins.filter((p) => !p.isDraft || пинИмеетПравки(p));
    if (реальныеПины.length === 0) {
      body.appendChild(el('div', 'empty-state', 'Пока нет ни одного изменённого блока.'));
      return;
    }

    for (const пин of реальныеПины) {
      const selected = пин.id === состояние.selectedPinId;
      const item = el('div', `pin-item${selected ? ' selected' : ''}`);
      item.addEventListener('click', () => {
        состояние.selectedPinId = пин.id;
        состояние.activeTab = 'edit';
        if (IS_SIDEBAR) {
          отправитьКомандуИзСайдбара({ action: 'selectPin', id: пин.id }, true);
          return;
        }
        const элемент = элементПина(пин);
        if (элемент) {
          элемент.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => обновитьПозицииМаркеров(), 350);
        }
        отрисоватьВсё();
      });

      const head = el('div', 'pin-item-head');
      const title = el('div', 'panel-title');
      title.appendChild(el('span', 'panel-title-badge', `#${пин.id}`));
      const diffCount = Object.keys(пин.styleChanges || {}).length;
      if (diffCount > 0) {
        title.appendChild(el('span', 'btn btn-sm', `${diffCount} CSS`));
      }
      head.appendChild(title);

      const del = el('button', 'btn btn-sm btn-danger', 'Удалить');
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        удалитьПин(пин.id);
      });
      head.appendChild(del);
      item.appendChild(head);

      item.appendChild(el('div', 'pin-item-meta', пин.selector));
      if (пин.comment) {
        item.appendChild(el('div', 'pin-item-comment', пин.comment));
      } else {
        const empty = el('div', 'pin-item-meta', 'Без комментария');
        empty.style.fontStyle = 'italic';
        item.appendChild(empty);
      }

      body.appendChild(item);
    }

    const actions = el('div', 'control-inputs studio-pad');
    actions.style.marginTop = '4px';
    const btnAdd = el('button', 'btn btn-primary', '+ Выбрать ещё');
    btnAdd.style.flex = '1';
    btnAdd.addEventListener('click', () => переключательПикера(true));
    const btnClear = el('button', 'btn btn-danger', 'Очистить всё');
    btnClear.addEventListener('click', () => очиститьВсеПины(true));
    actions.appendChild(btnAdd);
    actions.appendChild(btnClear);
    body.appendChild(actions);
  }

  /** Отрисовывает вкладку JSON-экспорта. */
  function отрисоватьВкладкуЭкспорт(body) {
    const wrap = el('div', 'studio-pad');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.gap = '8px';

    const actions = el('div', 'control-inputs');
    const btnCopy = el('button', 'btn btn-primary', 'Копировать JSON');
    btnCopy.style.flex = '1';
    btnCopy.addEventListener('click', () => скопироватьJSON());
    const btnDownload = el('button', 'btn', 'Скачать .json');
    btnDownload.addEventListener('click', () => скачатьJSON());
    actions.appendChild(btnCopy);
    actions.appendChild(btnDownload);
    wrap.appendChild(actions);

    const hint = el(
      'div',
      'pin-item-meta',
      'Данные также автоматически доступны агенту в DOM: <script id="__agent_ui_feedback">.'
    );
    hint.style.whiteSpace = 'normal';
    wrap.appendChild(hint);

    const pre = el('pre', 'export-pre', IS_SIDEBAR && состояние._sidebarExportJson ? состояние._sidebarExportJson : JSON.stringify(построитьЭкспорт(), null, 2));
    wrap.appendChild(pre);
    body.appendChild(wrap);
  }

  /** Отрисовывает вкладку настроек расширения (стиль панели + выбор темы). */
  function отрисоватьВкладкуНастройки(body) {
    // Выбор стиля раскладки панели
    const layoutBox = el('div', 'group');
    const layoutHead = el('div', 'group-header');
    layoutHead.style.cursor = 'default';
    layoutHead.appendChild(el('span', '', 'Стиль панели'));
    layoutBox.appendChild(layoutHead);

    const layoutContent = el('div', 'group-content');
    const layoutGrid = el('div', 'theme-grid');
    for (const [id, name, desc] of [
      ['studio', 'Плоский Studio (Pro)', 'Плоские секции без отступов + боковая полоска вкладок справа'],
      ['cards', 'Карточки (Классический)', 'Скруглённые карточки и горизонтальные вкладки сверху'],
    ]) {
      const card = el('button', `theme-card${состояние.layout === id ? ' active' : ''}`);
      card.type = 'button';
      const info = el('div', 'theme-card-info');
      info.appendChild(el('span', 'theme-card-name', name));
      info.appendChild(el('span', 'theme-card-desc', desc));
      card.appendChild(info);
      card.addEventListener('click', () => {
        состояние.layout = id;
        host.dataset.layout = id;
        сохранитьНастройки();
        отрисоватьВсё();
        показатьУведомление(`Стиль: ${name}`);
      });
      layoutGrid.appendChild(card);
    }
    layoutContent.appendChild(layoutGrid);
    layoutBox.appendChild(layoutContent);
    body.appendChild(layoutBox);

    const box = el('div', 'group');
    const head = el('div', 'group-header');
    head.style.cursor = 'default';
    head.appendChild(el('span', '', 'Тема оформления панели'));
    box.appendChild(head);

    const content = el('div', 'group-content');
    const grid = el('div', 'theme-grid');

    for (const тема of ТЕМЫ_ОФОРМЛЕНИЯ) {
      const card = el('button', `theme-card${состояние.theme === тема.id ? ' active' : ''}`);
      card.type = 'button';

      const info = el('div', 'theme-card-info');
      info.appendChild(el('span', 'theme-card-name', тема.name));
      info.appendChild(el('span', 'theme-card-desc', тема.desc));

      const swatches = el('div', 'theme-swatches');
      for (const hex of тема.swatches) {
        const sw = el('span', 'theme-swatch');
        sw.style.background = hex;
        swatches.appendChild(sw);
      }

      card.append(info, swatches);
      card.addEventListener('click', () => {
        применитьТему(тема.id, true);
        отрисоватьВсё();
        показатьУведомление(`Тема: ${тема.name}`);
      });
      grid.appendChild(card);
    }

    content.appendChild(grid);
    box.appendChild(content);
    body.appendChild(box);

    const hint = el(
      'div',
      'pin-item-meta studio-pad',
      'Тема и стиль сохраняются глобально для всех сайтов. Хоткеи: Alt+Shift+E (выбор блока), Alt+Shift+H (скрыть/показать).'
    );
    hint.style.whiteSpace = 'normal';
    body.appendChild(hint);
  }

  /** Создаёт SVG-иконку (безопасно через createElementNS) для вертикального рейла. */
  function создатьSvgИконку(paths) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    for (const d of paths) {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  /** Создаёт тонкую вертикальную полоску вкладок справа от панели (режим Studio). */
  function создатьБоковойРейл() {
    const rail = el('div', 'panel-rail');

    const items = [
      {
        id: 'edit',
        title: 'Правки стилей и комментарий',
        paths: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'],
      },
      {
        id: 'list',
        title: `Список выделенных блоков (${состояние.pins.length})`,
        badge: состояние.pins.length > 0 ? String(состояние.pins.length) : '',
        paths: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
      },
      {
        id: 'export',
        title: 'JSON экспорт для агента',
        paths: ['M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h1', 'M16 21h1a2 2 0 0 0 2-2v-5a2 2 0 0 1 2-2 2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1'],
      },
    ];

    for (const item of items) {
      const b = el('button', `rail-btn${состояние.activeTab === item.id ? ' active' : ''}`);
      b.type = 'button';
      b.title = item.title;
      b.appendChild(создатьSvgИконку(item.paths));
      if (item.badge) {
        b.appendChild(el('span', 'rail-badge', item.badge));
      }
      b.addEventListener('click', () => {
        состояние.activeTab = item.id;
        отрисоватьПанель();
      });
      rail.appendChild(b);
    }

    // Быстрый переключатель левого дерева DOM прямо с рейла
    if (treeCtrl || IS_SIDEBAR) {
      const bTree = el('button', `rail-btn${состояние.treeOpen ? ' active' : ''}`);
      bTree.type = 'button';
      bTree.title = состояние.treeOpen ? 'Свернуть дерево DOM' : 'Открыть дерево DOM';
      bTree.appendChild(создатьSvgИконку(['M3 5h6v4H3z', 'M15 5h6v4h-6z', 'M15 15h6v4h-6z', 'M6 9v8h9', 'M9 7h6']));
      bTree.addEventListener('click', () => {
        if (IS_SIDEBAR) {
          отправитьКомандуИзСайдбара({ action: 'toggleTree' }, true);
          return;
        }
        состояние.treeOpen = !состояние.treeOpen;
        treeCtrl.setOpen(состояние.treeOpen);
        сохранитьНастройки();
        отрисоватьВсё();
      });
      rail.appendChild(bTree);
    }

    rail.appendChild(el('div', 'rail-spacer'));

    // Настройки / темы (внизу рейла)
    const bSettings = el('button', `rail-btn${состояние.activeTab === 'settings' ? ' active' : ''}`);
    bSettings.type = 'button';
    bSettings.title = 'Настройки, стиль и темы оформления';
    bSettings.appendChild(создатьSvgИконку([
      'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
      'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
    ]));
    bSettings.addEventListener('click', () => {
      состояние.activeTab = состояние.activeTab === 'settings' ? 'edit' : 'settings';
      отрисоватьПанель();
    });
    rail.appendChild(bSettings);

    return rail;
  }

  /** Перерисовывает основную плавающую панель. */
  function отрисоватьПанель() {
    const показывать = IS_SIDEBAR
      ? true
      : состояние.overlayVisible &&
        !состояние.sidebarOpen &&
        (состояние.pins.length > 0 || (состояние.dockExpanded && состояние.activeTab !== 'edit'));

    if (!показывать) {
      if (colorPicker) colorPicker.closeActivePopover();
      panelEl.classList.add('hidden');
      return;
    }

    const пин = найтиПин(состояние.selectedPinId) || состояние.pins[0] || null;
    if (пин && состояние.selectedPinId !== пин.id) {
      состояние.selectedPinId = пин.id;
    }

    // Сохраняем позицию скролла панели, если пользователь остаётся на том же пине и той же вкладке
    const prevBody = panelEl.querySelector('.panel-body');
    const currentPinId = пин ? пин.id : null;
    const sameContext =
      prevBody &&
      состояние.lastRenderedPinId === currentPinId &&
      состояние.lastRenderedTab === состояние.activeTab;
    const savedScrollTop = sameContext ? prevBody.scrollTop : 0;

    panelEl.classList.remove('hidden');
    panelEl.classList.toggle('collapsed', !IS_SIDEBAR && состояние.panelCollapsed);
    if (!IS_SIDEBAR) {
      const defaultWidth = состояние.layout === 'studio' ? 368 : 340;
      const panelWidth = состояние.panelSize.width
        ? Math.max(300, Math.min(состояние.panelSize.width, Math.max(300, window.innerWidth - 16)))
        : defaultWidth;
      if (состояние.panelPos.x === null || состояние.panelPos.y === null) {
        состояние.panelPos = {
          x: Math.max(16, window.innerWidth - panelWidth - 16),
          y: 16,
        };
      }
      const clampedX = Math.max(8, Math.min(состояние.panelPos.x, Math.max(8, window.innerWidth - panelWidth - 8)));
      const clampedY = Math.max(8, Math.min(состояние.panelPos.y, Math.max(8, window.innerHeight - 120)));
      panelEl.style.left = `${clampedX}px`;
      panelEl.style.top = `${clampedY}px`;
      panelEl.style.width = `${panelWidth}px`;
      if (состояние.panelSize.height) {
        const clampedH = Math.max(260, Math.min(состояние.panelSize.height, Math.max(260, window.innerHeight - clampedY - 8)));
        panelEl.style.height = `${clampedH}px`;
        panelEl.style.maxHeight = 'none';
      } else {
        panelEl.style.height = '';
        panelEl.style.maxHeight = '';
      }
    }

    panelEl.textContent = '';

    const mainCol = el('div', 'panel-main');

    // Шапка (перетаскиваемая)
    const header = el('div', 'panel-header');
    const titleWrap = el('div', 'panel-title');
    if (пин) {
      const isEmptyDraft = Boolean(пин.isDraft && !пинИмеетПравки(пин));
      const badge = el('span', 'panel-title-badge', isEmptyDraft ? '•' : `#${пин.id}`);
      if (isEmptyDraft) {
        badge.style.opacity = '0.65';
        badge.title = 'Просмотр элемента (блок создастся после первой правки или комментария)';
      }
      titleWrap.appendChild(badge);

      const elNode = элементПина(пин);
      const shortText = (elNode && elNode._isVirtual ? elNode._shortLabel : helper.краткаяПодписьЭлемента(elNode)) || пин.selector;
      const modifiedPins = состояние.pins.filter((p) => пинИмеетПравки(p));

      const pinSelect = el('select', 'header-pin-select');
      pinSelect.title = 'Переключиться на любой изменённый блок';
      pinSelect.addEventListener('mousedown', (e) => e.stopPropagation());
      pinSelect.addEventListener('click', (e) => e.stopPropagation());

      if (!пинИмеетПравки(пин)) {
        const curOpt = el('option', '', `${shortText} (без правок)`);
        curOpt.value = String(пин.id);
        curOpt.selected = true;
        pinSelect.appendChild(curOpt);
      }

      if (modifiedPins.length > 0) {
        for (const mp of modifiedPins) {
          const mpNode = элементПина(mp);
          const mpLabel = (mpNode && mpNode._isVirtual ? mpNode._shortLabel : helper.краткаяПодписьЭлемента(mpNode)) || mp.selector;
          const cssCount = Object.keys(mp.styleChanges || {}).length;
          const parts = [];
          if (cssCount > 0) parts.push(`${cssCount} CSS`);
          if ((mp.comment || '').trim()) parts.push('коммент');
          const opt = el('option', '', `#${mp.id} ${mpLabel}${parts.length ? ` (${parts.join(', ')})` : ''}`);
          opt.value = String(mp.id);
          if (mp.id === пин.id) opt.selected = true;
          pinSelect.appendChild(opt);
        }
      } else if (пинИмеетПравки(пин)) {
        const curOpt = el('option', '', `#${пин.id} ${shortText}`);
        curOpt.value = String(пин.id);
        curOpt.selected = true;
        pinSelect.appendChild(curOpt);
      }

      pinSelect.addEventListener('change', () => {
        const targetId = Number(pinSelect.value);
        if (!targetId || targetId === пин.id) return;
        состояние.selectedPinId = targetId;
        состояние.activeTab = 'edit';
        if (IS_SIDEBAR) {
          отправитьКомандуИзСайдбара({ action: 'selectPin', id: targetId }, true);
          return;
        }
        удалитьПустыеЧерновики(targetId);
        const targetPin = найтиПин(targetId);
        const targetEl = targetPin ? элементПина(targetPin) : null;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => обновитьПозицииМаркеров(), 350);
        }
        сохранитьИОбновитьМост();
        отрисоватьВсё();
      });

      titleWrap.appendChild(pinSelect);
    } else {
      titleWrap.appendChild(el('span', '', 'MCP Дизайн студия АО'));
    }
    header.appendChild(titleWrap);

    const headerBtns = el('div', 'control-inputs');
    const btnPick = el('button', `btn btn-sm${состояние.pickerActive ? ' btn-primary' : ''}`, '+');
    btnPick.title = 'Выбрать ещё один блок';
    btnPick.addEventListener('click', (e) => {
      e.stopPropagation();
      переключательПикера();
    });
    const btnCollapse = el('button', 'btn btn-sm btn-icon btn-collapse', состояние.panelCollapsed ? '▢' : '—');
    btnCollapse.title = состояние.panelCollapsed ? 'Развернуть панель' : 'Свернуть в полоску (заголовок)';
    btnCollapse.addEventListener('click', (e) => {
      e.stopPropagation();
      состояние.panelCollapsed = !состояние.panelCollapsed;
      отрисоватьПанель();
    });
    if (!IS_SIDEBAR) {
      header.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        состояние.panelCollapsed = !состояние.panelCollapsed;
        отрисоватьПанель();
      });
    }
    headerBtns.appendChild(btnPick);
    headerBtns.appendChild(btnCollapse);
    header.appendChild(headerBtns);
    if (!IS_SIDEBAR) включитьПеретаскивание(header);
    mainCol.appendChild(header);

    // Навигация родитель / потомок + размеры
    if (пин) {
      const элемент = элементПина(пин);
      const nav = el('div', 'panel-nav');
      const btnParent = el('button', 'btn btn-sm', '↑ Родитель');
      btnParent.disabled = элемент && элемент._isVirtual
        ? !элемент._canGoParent
        : (!элемент || !элемент.parentElement || элемент.parentElement === document.documentElement);
      btnParent.addEventListener('click', () => {
        if (IS_SIDEBAR) {
          отправитьКомандуИзСайдбара({ action: 'selectParent', pinId: пин.id }, true);
        } else if (элемент && элемент.parentElement) {
          сменитьЭлементПина(пин, элемент.parentElement);
        }
      });

      const btnChild = el('button', 'btn btn-sm', '↓ Внутрь');
      const первыйРебёнок = элемент && !элемент._isVirtual ? Array.from(элемент.children).find((c) => !нашЭлемент(c)) : null;
      btnChild.disabled = элемент && элемент._isVirtual ? !элемент._canGoChild : !первыйРебёнок;
      btnChild.addEventListener('click', () => {
        if (IS_SIDEBAR) {
          отправитьКомандуИзСайдбара({ action: 'selectChild', pinId: пин.id }, true);
        } else if (первыйРебёнок) {
          сменитьЭлементПина(пин, первыйРебёнок);
        }
      });

      nav.appendChild(btnParent);
      nav.appendChild(btnChild);
      if (элемент) {
        const rect = элемент.getBoundingClientRect();
        nav.appendChild(el('span', 'dims-pill', `${Math.round(rect.width)}×${Math.round(rect.height)}`));
      }
      mainCol.appendChild(nav);
    }

    // Горизонтальные вкладки (видны в режиме cards; в режиме studio вместо них правый рейл)
    const tabs = el('div', 'tabs');
    for (const [id, название, extraClass] of [
      ['edit', 'Правки', ''],
      ['list', `Список (${состояние.pins.length})`, ''],
      ['export', 'JSON', ''],
      ['settings', '⚙', 'tab-icon'],
    ]) {
      const t = el('button', `tab${extraClass ? ' ' + extraClass : ''}${состояние.activeTab === id ? ' active' : ''}`, название);
      if (id === 'settings') t.title = 'Настройки и темы оформления';
      t.addEventListener('click', () => {
        состояние.activeTab = id;
        отрисоватьПанель();
      });
      tabs.appendChild(t);
    }
    mainCol.appendChild(tabs);

    // Тело
    const body = el('div', 'panel-body');
    if (состояние.activeTab === 'edit') {
      отрисоватьВкладкуПравки(body, пин);
    } else if (состояние.activeTab === 'list') {
      отрисоватьВкладкуСписок(body);
    } else if (состояние.activeTab === 'settings') {
      отрисоватьВкладкуНастройки(body);
    } else {
      отрисоватьВкладкуЭкспорт(body);
    }
    mainCol.appendChild(body);

    // Восстанавливаем scrollTop, чтобы изменение select/контрола не перебрасывало панель наверх
    состояние.lastRenderedPinId = currentPinId;
    состояние.lastRenderedTab = состояние.activeTab;
    body.scrollTop = savedScrollTop;

    // Футер
    if (пин && состояние.activeTab === 'edit') {
      const footer = el('div', 'panel-footer');
      const btnReset = el('button', 'btn btn-sm', 'Сбросить стили');
      btnReset.disabled = Object.keys(пин.styleChanges || {}).length === 0;
      btnReset.addEventListener('click', () => сброситьВсеСтилиПина(пин));

      const right = el('div', 'control-inputs');
      const btnDel = el('button', 'btn btn-sm btn-danger', 'Удалить блок');
      btnDel.addEventListener('click', () => удалитьПин(пин.id));
      right.appendChild(btnDel);

      footer.appendChild(btnReset);
      footer.appendChild(right);
      mainCol.appendChild(footer);
    }

    // Нижняя панель действий (док) внутри боковой панели Firefox
    if (IS_SIDEBAR) {
      const sDock = el('div', 'sidebar-dock');
      const bPick = el(
        'button',
        `btn btn-pick-bright${состояние.pickerActive ? ' active' : ''}`,
        состояние.pickerActive ? '● Выбираю… (Esc)' : '+ Выбрать блок'
      );
      bPick.addEventListener('click', () => переключательПикера());
      sDock.appendChild(bPick);

      if (состояние.pins.some((p) => пинИмеетПравки(p))) {
        const bApply = el(
          'button',
          `btn btn-apply-agent${состояние.applyRequested ? ' pending' : ''}`,
          состояние.applyRequested ? '⏳ Жду агента…' : '✓ Применить'
        );
        bApply.title = 'Отправить AI-агенту сигнал считать и применить правки';
        bApply.addEventListener('click', () => запроситьПрименениеУАгента());
        sDock.appendChild(bApply);
      }

      if (состояние.pins.length > 0) {
        const bList = el('button', 'btn btn-accent', `Правки: ${состояние.pins.length}`);
        bList.addEventListener('click', () => {
          состояние.activeTab = состояние.activeTab === 'list' ? 'edit' : 'list';
          отрисоватьПанель();
        });
        sDock.appendChild(bList);

        const bPrev = el('button', 'btn', состояние.previewMode === 'original' ? 'Показ: ДО' : 'Показ: ПОСЛЕ');
        bPrev.title = 'Переключить просмотр страницы ДО / ПОСЛЕ правок';
        bPrev.addEventListener('click', () => {
          отправитьКомандуИзСайдбара({ action: 'togglePreview' }, true);
        });
        sDock.appendChild(bPrev);

        const bCopy = el('button', 'btn', 'Копировать');
        bCopy.title = 'Скопировать JSON со всеми правками';
        bCopy.addEventListener('click', () => {
          const jsonText = состояние._sidebarExportJson || JSON.stringify(построитьЭкспорт(), null, 2);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(jsonText).then(() => показатьУведомление('JSON скопирован в буфер')).catch(() => {});
          }
        });
        sDock.appendChild(bCopy);
      }

      const bEye = el('button', 'btn btn-icon', состояние.overlayVisible ? '✕' : '👁');
      bEye.title = состояние.overlayVisible ? 'Скрыть метки на странице (Alt+Shift+H)' : 'Показать метки на странице';
      bEye.addEventListener('click', () => {
        отправитьКомандуИзСайдбара({ action: 'toggleOverlay' }, true);
      });
      sDock.appendChild(bEye);

      mainCol.appendChild(sDock);
    }

    panelEl.appendChild(mainCol);
    panelEl.appendChild(создатьБоковойРейл());

    const resizeHandle = el('div', 'panel-resize-bl');
    resizeHandle.title = 'Потяни, чтобы изменить размер панели (двойной клик — сброс)';
    включитьИзменениеРазмера(resizeHandle);
    panelEl.appendChild(resizeHandle);
  }

  function отрисоватьВсё() {
    отрисоватьДок();
    отрисоватьПанель();
    обновитьПозицииМаркеров();
    if (treeCtrl) {
      const showEntry = состояние.pickerActive || состояние.pins.length > 0 || состояние.dockExpanded;
      treeCtrl.setVisibility({ visible: состояние.overlayVisible, showEntry });
      const activePin = найтиПин(состояние.selectedPinId);
      treeCtrl.focusElement(activePin ? элементПина(activePin) : null);
    }
  }

  /** Изменение размера панели за нижний левый угол (правый и верхний края остаются на месте). */
  function включитьИзменениеРазмера(handle) {
    handle.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = panelEl.getBoundingClientRect();
      const defaultWidth = состояние.layout === 'studio' ? 368 : 340;
      состояние.panelSize = { width: null, height: null };
      состояние.panelPos.x = Math.max(8, Math.round(rect.right - defaultWidth));
      сохранитьНастройки();
      отрисоватьПанель();
    });

    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = panelEl.getBoundingClientRect();
      const origRight = rect.right;
      const origTop = rect.top;
      const origWidth = rect.width;
      const origHeight = rect.height;

      const onMove = (ev) => {
        const minW = 300;
        const maxW = Math.max(minW, Math.min(920, origRight - 8));
        const newW = Math.round(Math.max(minW, Math.min(origWidth + (startX - ev.clientX), maxW)));
        const newLeft = Math.round(origRight - newW);

        const minH = 260;
        const maxH = Math.max(minH, window.innerHeight - origTop - 8);
        const newH = Math.round(Math.max(minH, Math.min(origHeight + (ev.clientY - startY), maxH)));

        состояние.panelPos = { x: newLeft, y: Math.round(origTop) };
        состояние.panelSize = { width: newW, height: newH };
        panelEl.style.left = `${newLeft}px`;
        panelEl.style.width = `${newW}px`;
        panelEl.style.height = `${newH}px`;
        panelEl.style.maxHeight = 'none';
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove, true);
        window.removeEventListener('mouseup', onUp, true);
        сохранитьНастройки();
      };

      window.addEventListener('mousemove', onMove, true);
      window.addEventListener('mouseup', onUp, true);
    });
  }

  /** Перетаскивание панели за шапку. */
  function включитьПеретаскивание(handle) {
    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = panelEl.getBoundingClientRect();
      const origX = rect.left;
      const origY = rect.top;

      const onMove = (ev) => {
        состояние.panelPos = {
          x: Math.max(8, Math.min(origX + (ev.clientX - startX), window.innerWidth - 120)),
          y: Math.max(8, Math.min(origY + (ev.clientY - startY), window.innerHeight - 60)),
        };
        panelEl.style.left = `${состояние.panelPos.x}px`;
        panelEl.style.top = `${состояние.panelPos.y}px`;
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove, true);
        window.removeEventListener('mouseup', onUp, true);
      };
      window.addEventListener('mousemove', onMove, true);
      window.addEventListener('mouseup', onUp, true);
    });
  }

  /** Включает/выключает режим выбора элементов. */
  function переключательПикера(принудительно) {
    if (IS_SIDEBAR) {
      отправитьКомандуИзСайдбара({ action: 'togglePicker', force: typeof принудительно === 'boolean' ? принудительно : undefined }, true);
      return;
    }
    состояние.pickerActive = typeof принудительно === 'boolean' ? принудительно : !состояние.pickerActive;
    if (состояние.pickerActive) {
      состояние.overlayVisible = true;
      состояние.dockExpanded = true;
      показатьУведомление('Кликни по любому блоку (Esc — отмена)');
    } else {
      скрытьHover();
    }
    сохранитьИОбновитьМост();
    отрисоватьВсё();
  }

  /** Обработчики мыши/клавиатуры на странице (в capture-фазе для надёжного перехвата кликов). */
  document.addEventListener(
    'mousemove',
    (e) => {
      if (!состояние.pickerActive || !состояние.overlayVisible) return;
      const path = e.composedPath ? e.composedPath() : [e.target];
      if (path.some((n) => n === host)) {
        скрытьHover();
        return;
      }
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (!target || нашЭлемент(target)) {
        скрытьHover();
        return;
      }
      обновитьHover(target);
    },
    true
  );

  document.addEventListener(
    'click',
    (e) => {
      if (!состояние.pickerActive || !состояние.overlayVisible) return;
      const path = e.composedPath ? e.composedPath() : [e.target];
      if (path.some((n) => n === host)) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (target && !нашЭлемент(target)) {
        добавитьИлиВыбратьПин(target);
      }
    },
    true
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && состояние.pickerActive) {
        e.preventDefault();
        переключательПикера(false);
      } else if (e.altKey && e.shiftKey && e.code === 'KeyE') {
        e.preventDefault();
        переключательПикера();
      } else if (e.altKey && e.shiftKey && e.code === 'KeyH') {
        e.preventDefault();
        состояние.overlayVisible = !состояние.overlayVisible;
        if (!состояние.overlayVisible) {
          состояние.pickerActive = false;
          скрытьHover();
        }
        сохранитьИОбновитьМост();
        отрисоватьВсё();
      }
    },
    true
  );

  /** Пересчёт позиций маркеров при прокрутке и изменении окна. */
  let rafId = null;
  function запланироватьПерерисовкуМаркеров() {
    if (rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      обновитьПозицииМаркеров();
      if (состояние.hoveredElement) обновитьHover(состояние.hoveredElement);
    });
  }
  window.addEventListener('scroll', запланироватьПерерисовкуМаркеров, true);
  window.addEventListener('resize', запланироватьПерерисовкуМаркеров);

  /** Собирает полный снимок состояния для Firefox Sidebar (тот же UI, что и в плавающей панели). */
  function собратьСнимокДляСайдбара() {
    const allProps = new Set([
      'display', 'flex-direction', 'justify-content', 'align-items', 'flex-wrap', 'gap',
      'grid-template-columns', 'grid-template-rows', 'justify-items', 'align-content',
      'grid-auto-flow', 'row-gap', 'column-gap', 'flex-grow', 'flex-shrink', 'flex-basis',
      'align-self', 'order', 'grid-column', 'grid-row', 'background-image', 'box-shadow',
    ]);
    for (const группа of helper.ГРУППЫ_СТИЛЕЙ || []) {
      for (const к of группа.controls || []) {
        allProps.add(к.prop);
        if (к.subProps) for (const sp of к.subProps) allProps.add(sp.prop);
      }
    }
    for (const arr of [helper.КОНТРОЛЫ_FLEX, helper.КОНТРОЛЫ_GRID, helper.КОНТРОЛЫ_FLEX_ITEM, helper.КОНТРОЛЫ_GRID_ITEM]) {
      for (const к of arr || []) allProps.add(к.prop);
    }

    const activeId = состояние.selectedPinId ?? (состояние.pins[0] ? состояние.pins[0].id : null);
    const pinsSnap = состояние.pins.map((p) => {
      const elNode = элементПина(p);
      const isSelected = p.id === activeId;
      const computedMap = {};
      let parentDisplay = '';
      let rectObj = { width: 0, height: 0, left: 0, top: 0 };
      let canGoParent = false;
      let canGoChild = false;
      let overriding = [];
      let pageStyles = [];

      if (isSelected && elNode) {
        const computed = getComputedStyle(elNode);
        for (const prop of allProps) {
          computedMap[prop] = computed.getPropertyValue(prop).trim();
        }
        const rect = elNode.getBoundingClientRect();
        rectObj = { width: rect.width, height: rect.height, left: rect.left, top: rect.top };
        const parentComputed = elNode.parentElement ? getComputedStyle(elNode.parentElement) : null;
        parentDisplay = parentComputed ? parentComputed.display : '';
        const firstChild = Array.from(elNode.children).find((c) => !нашЭлемент(c));
        canGoParent = Boolean(elNode.parentElement && elNode.parentElement !== document.documentElement);
        canGoChild = Boolean(firstChild);
        overriding = helper.найтиВложенныеПеребивающиеFontSize
          ? helper.найтиВложенныеПеребивающиеFontSize(elNode).map((item) => ({
              label: item.label,
              fontSize: item.fontSize,
              selector: helper.построитьСелектор(item.element),
            }))
          : [];
        pageStyles = состояние.showPageStyles && helper.получитьЗаданныеСтилиЭлемента
          ? helper.получитьЗаданныеСтилиЭлемента(elNode, p.inlineBefore).slice(0, 40)
          : [];
      }
      return {
        id: p.id,
        isDraft: Boolean(p.isDraft),
        selector: p.selector,
        meta: p.meta,
        comment: p.comment || '',
        styleChanges: p.styleChanges || {},
        inlineBefore: p.inlineBefore || {},
        createdAt: p.createdAt,
        _shortLabel: helper.краткаяПодписьЭлемента(elNode) || p.selector,
        _computed: computedMap,
        _parentDisplay: parentDisplay,
        _rect: rectObj,
        _canGoParent: canGoParent,
        _canGoChild: canGoChild,
        _overridingFonts: overriding,
        _pageStyles: pageStyles,
      };
    });

    return {
      pickerActive: состояние.pickerActive,
      overlayVisible: состояние.overlayVisible,
      previewMode: состояние.previewMode,
      applyRequested: состояние.applyRequested,
      applyRequestedAt: состояние.applyRequestedAt,
      theme: состояние.theme,
      layout: состояние.layout,
      treeOpen: состояние.treeOpen,
      selectedPinId: состояние.selectedPinId,
      pins: pinsSnap,
      exportJson: bridgeEl ? bridgeEl.textContent : JSON.stringify(построитьЭкспорт(), null, 2),
    };
  }

  let sidebarTabId = null;
  function применитьСнимокВСайдбаре(snap) {
    if (!snap) return;
    состояние.pickerActive = Boolean(snap.pickerActive);
    состояние.overlayVisible = Boolean(snap.overlayVisible);
    состояние.applyRequested = Boolean(snap.applyRequested);
    состояние.applyRequestedAt = snap.applyRequestedAt || null;
    if (snap.previewMode === 'original' || snap.previewMode === 'modified') {
      состояние.previewMode = snap.previewMode;
    }
    состояние.treeOpen = Boolean(snap.treeOpen);
    состояние.selectedPinId = snap.selectedPinId;
    состояние._sidebarExportJson = snap.exportJson || '{}';
    if (snap.theme && snap.theme !== состояние.theme) {
      состояние.theme = snap.theme;
      host.dataset.theme = snap.theme;
    }
    if (snap.layout && (snap.layout === 'studio' || snap.layout === 'cards')) {
      состояние.layout = snap.layout;
      host.dataset.layout = snap.layout;
    }
    состояние.pins = (snap.pins || []).map((p) => {
      const virtualEl = {
        _isVirtual: true,
        _shortLabel: p._shortLabel,
        _computed: p._computed || {},
        _parentDisplay: p._parentDisplay || '',
        _rect: p._rect || { width: 0, height: 0, left: 0, top: 0 },
        _canGoParent: Boolean(p._canGoParent),
        _canGoChild: Boolean(p._canGoChild),
        _overridingFonts: p._overridingFonts || [],
        _pageStyles: p._pageStyles || [],
        getBoundingClientRect: () => p._rect || { width: 0, height: 0, left: 0, top: 0 },
      };
      return { ...p, _virtualEl: virtualEl };
    });
    отрисоватьПанель();
  }

  async function синхронизироватьСайдбар() {
    try {
      const [tab] = await api.tabs.query({ active: true, currentWindow: true });
      sidebarTabId = tab && tab.id ? tab.id : null;
      if (!sidebarTabId) return;
      const snap = await api.tabs.sendMessage(sidebarTabId, { type: 'UI_ANNOTATOR_GET_STATE' });
      применитьСнимокВСайдбаре(snap);
    } catch {
      состояние.pins = [];
      состояние.selectedPinId = null;
      отрисоватьПанель();
    }
  }

  async function отправитьКомандуИзСайдбара(cmd, rerender = true) {
    try {
      if (!sidebarTabId) {
        const [tab] = await api.tabs.query({ active: true, currentWindow: true });
        sidebarTabId = tab && tab.id ? tab.id : null;
      }
      if (!sidebarTabId) return;
      const snap = await api.tabs.sendMessage(sidebarTabId, { type: 'UI_ANNOTATOR_SIDEBAR_CMD', cmd });
      if (snap && rerender) применитьСнимокВСайдбаре(snap);
      else if (snap) состояние._sidebarExportJson = snap.exportJson || состояние._sidebarExportJson;
    } catch {
      // ignore
    }
  }

  /** Уведомляет открытый Firefox Sidebar об изменении состояния страницы (с защитой от эхо-цикла). */
  let внутриКомандыСайдбара = false;
  let sidebarNotifyTimer = null;
  function уведомитьСайдбар() {
    if (IS_SIDEBAR || !состояние.sidebarOpen || внутриКомандыСайдбара) return;
    clearTimeout(sidebarNotifyTimer);
    sidebarNotifyTimer = setTimeout(() => {
      try {
        api.runtime.sendMessage({ type: 'UI_ANNOTATOR_STATE_CHANGED' });
      } catch {
        // ignore
      }
    }, 60);
  }

  /** Команды от background.js и sidebar.js (клик по иконке, горячие клавиши, сайдбар). */
  api.runtime.onMessage.addListener((сообщение, _отправитель, sendResponse) => {
    if (!сообщение || !сообщение.type) return;
    if (сообщение.type === 'UI_ANNOTATOR_TOGGLE_PICKER') {
      переключательПикера();
      уведомитьСайдбар();
    } else if (сообщение.type === 'UI_ANNOTATOR_TOGGLE_OVERLAY') {
      состояние.overlayVisible = !состояние.overlayVisible;
      if (!состояние.overlayVisible) {
        состояние.pickerActive = false;
        скрытьHover();
      }
      сохранитьИОбновитьМост();
      отрисоватьВсё();
      уведомитьСайдбар();
    } else if (сообщение.type === 'UI_ANNOTATOR_SIDEBAR_STATE') {
      состояние.sidebarOpen = Boolean(сообщение.open);
      отрисоватьДок();
      отрисоватьПанель();
      if (sendResponse) sendResponse({ ok: true });
      return true;
    } else if (сообщение.type === 'UI_ANNOTATOR_GET_STATE') {
      состояние.sidebarOpen = true;
      отрисоватьДок();
      отрисоватьПанель();
      if (sendResponse) sendResponse(собратьСнимокДляСайдбара());
      return true;
    } else if (сообщение.type === 'UI_ANNOTATOR_SIDEBAR_CMD') {
      const cmd = сообщение.cmd || {};
      const пин = найтиПин(cmd.pinId != null ? Number(cmd.pinId) : состояние.selectedPinId) || состояние.pins[0] || null;
      внутриКомандыСайдбара = true;
      let lightweight = false;
      try {
        switch (cmd.action) {
          case 'togglePicker':
            переключательПикера(typeof cmd.force === 'boolean' ? cmd.force : undefined);
            break;
          case 'toggleOverlay':
            состояние.overlayVisible = !состояние.overlayVisible;
            if (!состояние.overlayVisible) {
              состояние.pickerActive = false;
              скрытьHover();
            }
            сохранитьИОбновитьМост();
            отрисоватьВсё();
            break;
          case 'togglePreview':
            состояние.previewMode = состояние.previewMode === 'original' ? 'modified' : 'original';
            for (const p of состояние.pins) применитьСтилиПина(p);
            сохранитьИОбновитьМост();
            отрисоватьВсё();
            break;
          case 'requestApply':
            состояние.applyRequested = true;
            состояние.applyRequestedAt = new Date().toISOString();
            сохранитьИОбновитьМост();
            отрисоватьВсё();
            break;
          case 'selectPin':
            if (найтиПин(Number(cmd.id))) {
              удалитьПустыеЧерновики(Number(cmd.id));
              состояние.selectedPinId = Number(cmd.id);
              const node = элементПина(найтиПин(Number(cmd.id)));
              if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
              сохранитьИОбновитьМост();
              отрисоватьВсё();
            }
            break;
          case 'setComment':
            lightweight = true;
            if (пин) {
              пин.comment = String(cmd.value || '');
              if (пин.isDraft && пинИмеетПравки(пин)) {
                пин.isDraft = false;
                if (treeCtrl) treeCtrl.refresh();
              }
              сохранитьИОбновитьМост();
            }
            break;
          case 'setStyle':
            lightweight = true;
            if (пин && cmd.prop) {
              установитьСвойствоПина(пин, cmd.prop, String(cmd.value ?? ''));
            }
            break;
          case 'resetProp':
            lightweight = true;
            if (пин && cmd.prop) {
              сброситьСвойствоПинаБезПерерисовки(пин, cmd.prop);
              сохранитьИОбновитьМост();
              обновитьПозицииМаркеров();
            }
            break;
          case 'resetPin':
            if (пин) сброситьВсеСтилиПина(пин);
            break;
          case 'deletePin':
            if (пин) удалитьПин(пин.id);
            break;
          case 'clearAll':
            очиститьВсеПины(Boolean(cmd.restoreStyles));
            break;
          case 'selectParent':
            if (пин) {
              const elNode = элементПина(пин);
              if (elNode && elNode.parentElement && elNode.parentElement !== document.documentElement) {
                сменитьЭлементПина(пин, elNode.parentElement);
              }
            }
            break;
          case 'selectChild':
            if (пин) {
              const elNode = элементПина(пин);
              const child = elNode ? Array.from(elNode.children).find((c) => !нашЭлемент(c)) : null;
              if (child) сменитьЭлементПина(пин, child);
            }
            break;
          case 'selectSelector':
            if (пин && cmd.selector) {
              try {
                const target = document.querySelector(cmd.selector);
                if (target) сменитьЭлементПина(пин, target);
              } catch {}
            }
            break;
          case 'setTheme':
            if (cmd.theme) применитьТему(cmd.theme, true);
            break;
          case 'toggleTree':
            if (treeCtrl) {
              состояние.treeOpen = !состояние.treeOpen;
              treeCtrl.setOpen(состояние.treeOpen);
              сохранитьНастройки();
            }
            break;
        }
      } finally {
        внутриКомандыСайдбара = false;
      }
      const resPayload = lightweight
        ? { ok: true, exportJson: bridgeEl ? bridgeEl.textContent : null }
        : собратьСнимокДляСайдбара();
      if (sendResponse) sendResponse(resPayload);
      return true;
    }
  });

  /**
   * Командный мост для AI-агента (через Firefox MCP evaluate_script).
   * Принимает JSON-строку в event.detail (обходит Xray-изоляцию Firefox).
   */
  window.addEventListener('agent-ui-feedback:command', (event) => {
    let cmd = null;
    try {
      cmd = typeof event.detail === 'string' ? JSON.parse(event.detail) : event.detail;
    } catch {
      return;
    }
    if (!cmd || !cmd.action) return;

    switch (cmd.action) {
      case 'setOverlay':
        состояние.overlayVisible = Boolean(cmd.visible);
        if (!состояние.overlayVisible) {
          состояние.pickerActive = false;
          скрытьHover();
        }
        break;
      case 'setPicker':
        состояние.pickerActive = Boolean(cmd.active);
        if (состояние.pickerActive) {
          состояние.overlayVisible = true;
          состояние.dockExpanded = true;
        } else {
          скрытьHover();
        }
        break;
      case 'previewMode':
        состояние.previewMode = cmd.mode === 'original' ? 'original' : 'modified';
        for (const пин of состояние.pins) применитьСтилиПина(пин);
        break;
      case 'focusPin': {
        const пин = найтиПин(Number(cmd.id));
        if (пин) {
          состояние.selectedPinId = пин.id;
          const элемент = элементПина(пин);
          if (элемент) элемент.scrollIntoView({ behavior: 'instant', block: 'center' });
          if (typeof cmd.openPanel === 'boolean') {
            состояние.overlayVisible = cmd.openPanel;
          }
        }
        break;
      }
      case 'clearPins':
        очиститьВсеПины(Boolean(cmd.restoreStyles));
        break;
      case 'ackApply':
        состояние.applyRequested = false;
        состояние.applyRequestedAt = null;
        break;
      case 'refresh':
        break;
      default:
        return;
    }

    состояние.lastCommand = { action: cmd.action, at: new Date().toISOString() };
    сохранитьИОбновитьМост();
    отрисоватьВсё();
  });

  if (IS_SIDEBAR) {
    const port = api.runtime.connect({ name: 'ui-annotator-sidebar' });
    void port;
    api.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'UI_ANNOTATOR_STATE_CHANGED') {
        синхронизироватьСайдбар();
      }
    });
    api.tabs.onActivated.addListener(() => синхронизироватьСайдбар());
    api.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (tabId === sidebarTabId && changeInfo.status === 'complete') {
        синхронизироватьСайдбар();
      }
    });
    синхронизироватьСайдбар();
  } else {
    загрузитьСостояние();
  }
})();
