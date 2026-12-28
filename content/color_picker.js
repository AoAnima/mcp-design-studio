/**
 * Кастомный RGBA/HSV Color Picker в стиле Chrome/Firefox DevTools.
 * Поддерживает:
 * - 2D поле насыщенности/яркости (HSV)
 * - ползунок оттенка (Hue 0..360)
 * - ползунок прозрачности (Alpha 0..1) на шахматном фоне
 * - точные поля R, G, B, A и текстовую строку hex/rgba
 * Работает полностью внутри Shadow DOM без внешних зависимостей.
 */

(function () {
  if (window.__UIAnnotatorColorPicker) return;

  /** Ограничение числа в диапазоне [min, max]. */
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /** Преобразует любую поддерживаемую CSS-строку цвета в объект { r, g, b, a }. */
  function parseColor(str) {
    const fallback = { r: 0, g: 0, b: 0, a: 1 };
    if (!str || typeof str !== 'string') return fallback;
    const raw = str.trim().toLowerCase();
    if (raw === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };

    // #rgb, #rgba, #rrggbb, #rrggbbaa
    if (raw.startsWith('#')) {
      const hex = raw.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
        return { r, g, b, a: clamp(round2(a), 0, 1) };
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        return { r, g, b, a: clamp(round2(a), 0, 1) };
      }
    }

    // rgb()/rgba() с запятыми или пробелами/слэшем
    const m = raw.match(
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
    );
    if (m) {
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      return {
        r: clamp(Math.round(parseFloat(m[1])), 0, 255),
        g: clamp(Math.round(parseFloat(m[2])), 0, 255),
        b: clamp(Math.round(parseFloat(m[3])), 0, 255),
        a: clamp(round2(Number.isFinite(a) ? a : 1), 0, 1),
      };
    }

    // Используем canvas/getComputedStyle как универсальный fallback для именованных цветов и hsl()
    try {
      const ctx = document.createElement('canvas').getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#010203';
        ctx.fillStyle = raw;
        const normalized = ctx.fillStyle;
        if (normalized !== '#010203' || raw === '#010203') {
          return parseColor(normalized);
        }
      }
    } catch {
      // ignore
    }

    return fallback;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function rgbToHsv(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;

    let h = 0;
    if (d !== 0) {
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
      else if (max === gn) h = ((bn - rn) / d + 2) * 60;
      else h = ((rn - gn) / d + 4) * 60;
    }
    const s = max === 0 ? 0 : d / max;
    const v = max;
    return { h, s, v };
  }

  function hsvToRgb(h, s, v) {
    const hh = ((h % 360) + 360) % 360;
    const c = v * s;
    const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (hh < 60) { r = c; g = x; }
    else if (hh < 120) { r = x; g = c; }
    else if (hh < 180) { g = c; b = x; }
    else if (hh < 240) { g = x; b = c; }
    else if (hh < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return {
      r: Math.round((r + m) * 255),
      g: Math.round((g + m) * 255),
      b: Math.round((b + m) * 255),
    };
  }

  function rgbToHex(r, g, b) {
    const hx = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return `#${hx(r)}${hx(g)}${hx(b)}`;
  }

  /** Форматирует { r, g, b, a } в компактную CSS-строку (#rrggbb при a=1, иначе rgba(...)). */
  function formatColor(rgba, forceRgba = false) {
    const r = clamp(Math.round(rgba.r), 0, 255);
    const g = clamp(Math.round(rgba.g), 0, 255);
    const b = clamp(Math.round(rgba.b), 0, 255);
    const a = clamp(round2(rgba.a), 0, 1);
    if (!forceRgba && a >= 1) {
      return rgbToHex(r, g, b);
    }
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  /** Общий стиль поповера (добавляется один раз в Shadow DOM). */
  const COLOR_PICKER_CSS = `
    .cp-field {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
      min-width: 0;
    }
    .cp-swatch-btn {
      position: relative;
      width: 26px;
      height: 22px;
      padding: 0;
      border-radius: 5px;
      border: 1px solid rgba(148, 163, 184, 0.45);
      background-color: #fff;
      background-image:
        linear-gradient(45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(-45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #cbd5e1 75%),
        linear-gradient(-45deg, transparent 75%, #cbd5e1 75%);
      background-size: 8px 8px;
      background-position: 0 0, 0 4px, 4px -4px, -4px 0;
      cursor: pointer;
      flex-shrink: 0;
      overflow: hidden;
    }
    .cp-swatch-fill {
      position: absolute;
      inset: 0;
    }
    .cp-popover {
      position: fixed;
      width: 248px;
      padding: 10px;
      background: var(--ua-panel-bg, #1f2430);
      color: var(--ua-text, #e2e8f0);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.32));
      border-radius: 10px;
      box-shadow: var(--ua-shadow, 0 18px 42px rgba(0, 0, 0, 0.6));
      z-index: 2147483647;
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      gap: 9px;
      user-select: none;
    }
    .cp-sv {
      position: relative;
      width: 100%;
      height: 136px;
      border-radius: 6px;
      overflow: hidden;
      cursor: crosshair;
      background: #ff0000;
      border: 1px solid rgba(255, 255, 255, 0.12);
    }
    .cp-sv-white {
      position: absolute;
      inset: 0;
      background: linear-gradient(to right, #ffffff, rgba(255, 255, 255, 0));
    }
    .cp-sv-black {
      position: absolute;
      inset: 0;
      background: linear-gradient(to top, #000000, rgba(0, 0, 0, 0));
    }
    .cp-sv-cursor {
      position: absolute;
      width: 13px;
      height: 13px;
      border-radius: 50%;
      border: 2px solid #ffffff;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(0, 0, 0, 0.35);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .cp-sliders-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .cp-preview-circle {
      position: relative;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      flex-shrink: 0;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background-color: #fff;
      background-image:
        linear-gradient(45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(-45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #cbd5e1 75%),
        linear-gradient(-45deg, transparent 75%, #cbd5e1 75%);
      background-size: 8px 8px;
      background-position: 0 0, 0 4px, 4px -4px, -4px 0;
      overflow: hidden;
    }
    .cp-preview-fill {
      position: absolute;
      inset: 0;
    }
    .cp-sliders {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .cp-track {
      position: relative;
      height: 12px;
      border-radius: 999px;
      cursor: pointer;
      border: 1px solid rgba(255, 255, 255, 0.14);
    }
    .cp-track-hue {
      background: linear-gradient(to right, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%);
    }
    .cp-track-alpha {
      background-color: #fff;
      background-image:
        linear-gradient(45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(-45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #cbd5e1 75%),
        linear-gradient(-45deg, transparent 75%, #cbd5e1 75%);
      background-size: 8px 8px;
      background-position: 0 0, 0 4px, 4px -4px, -4px 0;
      overflow: hidden;
    }
    .cp-track-alpha-grad {
      position: absolute;
      inset: 0;
      border-radius: 999px;
    }
    .cp-thumb {
      position: absolute;
      top: 50%;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #f8fafc;
      border: 2px solid #0f172a;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .cp-rgba-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 5px;
    }
    .cp-num-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
    }
    .cp-num-wrap input {
      width: 100%;
      background: var(--ua-input-bg, #0f172a);
      color: var(--ua-text, #f8fafc);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.3));
      border-radius: 5px;
      padding: 3px 2px;
      text-align: center;
      font: 500 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      outline: none;
      appearance: textfield;
      -moz-appearance: textfield;
    }
    .cp-num-wrap input::-webkit-inner-spin-button,
    .cp-num-wrap input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .cp-num-wrap input:focus { border-color: #38bdf8; }
    .cp-num-wrap span {
      font-size: 10px;
      color: #94a3b8;
      font-weight: 600;
    }
    .cp-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .cp-value-preview {
      flex: 1;
      min-width: 0;
      font: 500 10.5px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      color: var(--ua-accent, #bae6fd);
      background: var(--ua-input-bg, #0f172a);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.2));
      border-radius: 5px;
      padding: 4px 6px;
      outline: none;
    }

    /* Шапка перетаскивания поповера */
    .cp-drag-handle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 2px 2px 5px;
      margin: -2px 0 0;
      border-bottom: 1px solid var(--ua-border-soft, rgba(148, 163, 184, 0.16));
      cursor: move;
      user-select: none;
      flex-shrink: 0;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--ua-muted, #94a3b8);
    }
    .cp-drag-handle .btn {
      cursor: pointer;
    }

    /* Вкладки Сплошной / Градиент */
    .cp-mode-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3px;
      background: var(--ua-input-bg, #0f172a);
      padding: 3px;
      border-radius: 7px;
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.2));
    }
    .cp-mode-tab {
      border: none;
      background: transparent;
      color: var(--ua-muted, #94a3b8);
      font-size: 11px;
      font-weight: 600;
      padding: 4px 6px;
      border-radius: 5px;
      cursor: pointer;
    }
    .cp-mode-tab.active {
      background: var(--ua-surface, #1e293b);
      color: var(--ua-accent, #38bdf8);
    }

    /* Вертикальный конструктор градиентов */
    .cp-grad-section {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .cp-grad-bar-wrap {
      position: relative;
      height: 28px;
      padding: 5px 0;
      margin: 0 7px;
      cursor: copy;
    }
    .cp-grad-bar {
      position: relative;
      width: 100%;
      height: 18px;
      border-radius: 5px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background-color: #fff;
      background-image:
        linear-gradient(45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(-45deg, #cbd5e1 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #cbd5e1 75%),
        linear-gradient(-45deg, transparent 75%, #cbd5e1 75%);
      background-size: 8px 8px;
      background-position: 0 0, 0 4px, 4px -4px, -4px 0;
      overflow: hidden;
    }
    .cp-grad-bar-fill {
      position: absolute;
      inset: 0;
    }
    .cp-grad-handle {
      position: absolute;
      top: 1px;
      width: 10px;
      height: 26px;
      border-radius: 999px;
      border: 2px solid #ffffff;
      box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.7), 0 2px 6px rgba(0, 0, 0, 0.45);
      transform: translateX(-50%);
      cursor: ew-resize;
      padding: 0;
      box-sizing: border-box;
    }
    .cp-grad-handle.active {
      border-color: #38bdf8;
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.55), 0 2px 6px rgba(0, 0, 0, 0.55);
      z-index: 2;
    }
    .cp-grad-controls {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .cp-grad-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .cp-grad-types {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      flex: 1;
      background: var(--ua-input-bg, #0f172a);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.25));
      border-radius: 6px;
      padding: 2px;
      gap: 2px;
    }
    .cp-grad-type-btn {
      border: none;
      background: transparent;
      color: var(--ua-muted, #94a3b8);
      font-size: 10.5px;
      font-weight: 600;
      padding: 3px 5px;
      border-radius: 4px;
      cursor: pointer;
    }
    .cp-grad-type-btn.active {
      background: var(--ua-surface, #1e293b);
      color: var(--ua-accent, #f8fafc);
    }
    .cp-repeat-toggle {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 10.5px;
      font-weight: 600;
      color: var(--ua-muted, #94a3b8);
      padding: 3px 6px;
      border-radius: 6px;
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.25));
      background: var(--ua-input-bg, #0f172a);
      cursor: pointer;
      white-space: nowrap;
    }
    .cp-repeat-toggle.active {
      color: var(--ua-accent, #38bdf8);
      border-color: var(--ua-accent, #38bdf8);
    }
    .cp-repeat-toggle input {
      margin: 0;
      accent-color: var(--ua-accent, #38bdf8);
      cursor: pointer;
    }
    .cp-angle-dial {
      position: relative;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: 1.5px solid var(--ua-border-strong, #cbd5e1);
      background: var(--ua-input-bg, #0f172a);
      cursor: grab;
      flex-shrink: 0;
    }
    .cp-angle-dot {
      position: absolute;
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: var(--ua-accent, #38bdf8);
      transform: translate(-50%, -50%);
      pointer-events: none;
    }
    .cp-angle-input {
      width: 48px;
      background: var(--ua-input-bg, #0f172a);
      color: var(--ua-text, #f8fafc);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.3));
      border-radius: 5px;
      padding: 3px 5px;
      font: 500 11px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      text-align: center;
      outline: none;
      appearance: textfield;
      -moz-appearance: textfield;
    }
    .cp-angle-input::-webkit-inner-spin-button,
    .cp-angle-input::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .cp-grad-presets {
      display: grid;
      grid-template-columns: repeat(8, 1fr);
      gap: 4px;
    }
    .cp-grad-preset {
      height: 20px;
      border-radius: 5px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      cursor: pointer;
      padding: 0;
    }
    .cp-grad-preset:hover {
      border-color: #38bdf8;
      transform: scale(1.06);
    }
    .cp-stops-title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 700;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .cp-stops-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 112px;
      overflow-y: auto;
    }
    .cp-stop-row {
      display: grid;
      grid-template-columns: 20px 1fr 48px 20px;
      align-items: center;
      gap: 4px;
      padding: 3px 4px;
      border-radius: 6px;
      border: 1px solid transparent;
      background: var(--ua-surface-soft, rgba(15, 23, 42, 0.55));
      cursor: pointer;
    }
    .cp-stop-row.active {
      border-color: var(--ua-accent, #38bdf8);
      background: var(--ua-accent-soft, rgba(2, 132, 199, 0.16));
    }
    .cp-stop-swatch {
      width: 18px;
      height: 18px;
      border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      padding: 0;
      cursor: pointer;
    }
    .cp-stop-row input {
      min-width: 0;
      width: 100%;
      background: var(--ua-input-bg, #0f172a);
      color: var(--ua-text, #f1f5f9);
      border: 1px solid var(--ua-border, rgba(148, 163, 184, 0.25));
      border-radius: 4px;
      padding: 2px 4px;
      font: 500 10.5px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
      outline: none;
    }
    .cp-stop-pos {
      text-align: center;
      appearance: textfield;
      -moz-appearance: textfield;
    }
    .cp-stop-pos::-webkit-inner-spin-button,
    .cp-stop-pos::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }
    .cp-stop-del {
      border: none;
      background: transparent;
      color: #94a3b8;
      cursor: pointer;
      font-size: 13px;
      padding: 0;
      line-height: 1;
    }
    .cp-stop-del:hover:not(:disabled) { color: #fca5a5; }
    .cp-stop-del:disabled { opacity: 0.3; cursor: not-allowed; }
    .cp-popover.cp-wide {
      width: 286px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .cp-popover.cp-wide.cp-is-gradient .cp-content-host {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }
    .cp-popover.cp-wide.cp-is-gradient .cp-grad-section {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow-x: hidden;
      overflow-y: auto;
    }
    .cp-resize-br {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 14px;
      height: 14px;
      cursor: nwse-resize;
      z-index: 20;
    }
    .cp-resize-br::before,
    .cp-resize-br::after {
      content: "";
      position: absolute;
      right: 3px;
      bottom: 3px;
      border-right: 1.5px solid var(--ua-muted, #94a3b8);
      border-bottom: 1.5px solid var(--ua-muted, #94a3b8);
      opacity: 0.65;
      pointer-events: none;
    }
    .cp-resize-br::before { width: 7px; height: 7px; }
    .cp-resize-br::after { width: 3px; height: 3px; right: 5px; bottom: 5px; }
    .cp-resize-br:hover::before,
    .cp-resize-br:hover::after { border-color: var(--ua-accent, #38bdf8); opacity: 1; }
    .cp-popover.cp-wide.cp-is-gradient .cp-stops-list {
      flex: 1;
      min-height: 86px;
      max-height: none;
    }
    .cp-grad-bar-wrap,
    .cp-grad-controls,
    .cp-grad-presets,
    .cp-stops-title,
    .cp-mode-tabs,
    .cp-footer {
      flex-shrink: 0;
    }
    .cp-sv.cp-sv-compact {
      height: 108px;
      flex-shrink: 0;
    }
  `;

  /** Готовые пресеты градиентов (включая conic и repeating). */
  const GRADIENT_PRESETS = [
    { type: 'linear', repeating: false, angle: 90, position: 'center', stops: [{ color: '#2a7b9b', pos: 0 }, { color: '#57c785', pos: 50 }, { color: '#eddd53', pos: 100 }] },
    { type: 'linear', repeating: false, angle: 135, position: 'center', stops: [{ color: '#020024', pos: 0 }, { color: '#090979', pos: 35 }, { color: '#00d4ff', pos: 100 }] },
    { type: 'linear', repeating: false, angle: 135, position: 'center', stops: [{ color: '#ff7edb', pos: 0 }, { color: '#7b61ff', pos: 50 }, { color: '#36f9f6', pos: 100 }] },
    { type: 'radial', repeating: false, angle: 90, position: 'center', stops: [{ color: '#3f5efb', pos: 0 }, { color: '#fc466b', pos: 100 }] },
    { type: 'conic', repeating: false, angle: 0, position: 'center', stops: [{ color: '#ff7edb', pos: 0 }, { color: '#fede5d', pos: 33 }, { color: '#36f9f6', pos: 66 }, { color: '#ff7edb', pos: 100 }] },
    { type: 'conic', repeating: false, angle: 90, position: 'center', stops: [{ color: '#0f172a', pos: 0 }, { color: '#38bdf8', pos: 25 }, { color: '#0f172a', pos: 50 }, { color: '#a855f7', pos: 75 }, { color: '#0f172a', pos: 100 }] },
    { type: 'linear', repeating: true, angle: 45, position: 'center', stops: [{ color: '#1e293b', pos: 0 }, { color: '#1e293b', pos: 12 }, { color: '#38bdf8', pos: 12 }, { color: '#38bdf8', pos: 24 }] },
    { type: 'radial', repeating: true, angle: 90, position: 'center', stops: [{ color: '#0f172a', pos: 0 }, { color: '#14b8a6', pos: 15 }, { color: '#0f172a', pos: 30 }] },
  ];

  const DIRECTION_TO_ANGLE = {
    'to top': 0,
    'to top right': 45,
    'to right top': 45,
    'to right': 90,
    'to bottom right': 135,
    'to right bottom': 135,
    'to bottom': 180,
    'to bottom left': 225,
    'to left bottom': 225,
    'to left': 270,
    'to top left': 315,
    'to left top': 315,
  };

  /** Разделяет аргументы внутри скобок по запятым на верхнем уровне. */
  function splitArgsTopLevel(str) {
    const out = [];
    let cur = '';
    let depth = 0;
    for (let i = 0; i < str.length; i += 1) {
      const ch = str[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  /** Парсит CSS (repeating-)?(linear|radial|conic)-gradient(...). */
  function parseGradient(str) {
    if (!str || typeof str !== 'string') return null;
    const raw = str.trim();
    const m = raw.match(/^(repeating-)?(linear|radial|conic)-gradient\(([\s\S]+)\)$/i);
    if (!m) return null;

    const repeating = Boolean(m[1]);
    const type = m[2].toLowerCase();
    const args = splitArgsTopLevel(m[3]);
    if (args.length < 2) return null;

    let angle = type === 'conic' ? 0 : 90;
    let position = 'center';
    let stopStartIdx = 0;

    const first = args[0].trim().toLowerCase();
    if (type === 'linear') {
      const degMatch = first.match(/^(-?\d+(?:\.\d+)?)deg$/);
      if (degMatch) {
        angle = ((Math.round(parseFloat(degMatch[1])) % 360) + 360) % 360;
        stopStartIdx = 1;
      } else if (first in DIRECTION_TO_ANGLE) {
        angle = DIRECTION_TO_ANGLE[first];
        stopStartIdx = 1;
      } else if (first.startsWith('to ')) {
        stopStartIdx = 1;
      }
    } else if (type === 'radial') {
      const atMatch = first.match(/\bat\s+([a-z0-9%\s.-]+)/i);
      if (atMatch) {
        position = atMatch[1].trim();
        stopStartIdx = 1;
      } else if (/^(circle|ellipse)\b/.test(first)) {
        stopStartIdx = 1;
      }
    } else if (type === 'conic') {
      let consumed = false;
      const fromMatch = first.match(/\bfrom\s+(-?\d+(?:\.\d+)?)deg\b/i);
      if (fromMatch) {
        angle = ((Math.round(parseFloat(fromMatch[1])) % 360) + 360) % 360;
        consumed = true;
      }
      const atMatch = first.match(/\bat\s+([a-z0-9%\s.-]+)/i);
      if (atMatch) {
        position = atMatch[1].trim();
        consumed = true;
      }
      if (consumed) stopStartIdx = 1;
    }

    const rawStops = args.slice(stopStartIdx);
    const stops = rawStops.map((s, idx) => {
      const pm = s.trim().match(/^([\s\S]+?)\s+(-?\d+(?:\.\d+)?)(%|deg)\s*$/i);
      if (pm) {
        const val = parseFloat(pm[2]);
        const unit = pm[3].toLowerCase();
        const pct = unit === 'deg' ? (val / 360) * 100 : val;
        return {
          color: pm[1].trim(),
          pos: clamp(Math.round(pct), 0, 100),
        };
      }
      const autoPos = rawStops.length > 1 ? Math.round((idx / (rawStops.length - 1)) * 100) : 0;
      return { color: s.trim(), pos: autoPos };
    });

    if (stops.length < 2) return null;
    return { type, repeating, angle, position, stops };
  }

  /** Собирает объект градиента в CSS-строку. */
  function formatGradient(grad) {
    const sorted = [...grad.stops].sort((a, b) => a.pos - b.pos);
    const stopsStr = sorted.map((s) => `${s.color} ${clamp(Math.round(s.pos), 0, 100)}%`).join(', ');
    const prefix = grad.repeating ? 'repeating-' : '';
    const ang = ((Math.round(Number(grad.angle) || 0) % 360) + 360) % 360;

    if (grad.type === 'radial') {
      return `${prefix}radial-gradient(circle at ${grad.position || 'center'}, ${stopsStr})`;
    }
    if (grad.type === 'conic') {
      return `${prefix}conic-gradient(from ${ang}deg at ${grad.position || 'center'}, ${stopsStr})`;
    }
    return `${prefix}linear-gradient(${ang}deg, ${stopsStr})`;
  }

  /** Интерполирует цвет между ближайшими стопами на позиции pos (0..100). */
  function interpolateStopColor(stops, pos) {
    const sorted = [...stops].sort((a, b) => a.pos - b.pos);
    if (pos <= sorted[0].pos) return sorted[0].color;
    if (pos >= sorted[sorted.length - 1].pos) return sorted[sorted.length - 1].color;
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (pos >= a.pos && pos <= b.pos) {
        const t = b.pos === a.pos ? 0 : (pos - a.pos) / (b.pos - a.pos);
        const ca = parseColor(a.color);
        const cb = parseColor(b.color);
        return formatColor({
          r: Math.round(ca.r + (cb.r - ca.r) * t),
          g: Math.round(ca.g + (cb.g - ca.g) * t),
          b: Math.round(ca.b + (cb.b - ca.b) * t),
          a: round2(ca.a + (cb.a - ca.a) * t),
        });
      }
    }
    return sorted[0].color;
  }

  function cloneGradient(g) {
    return {
      type: g.type || 'linear',
      repeating: Boolean(g.repeating),
      angle: Number.isFinite(g.angle) ? g.angle : 90,
      position: g.position || 'center',
      stops: g.stops.map((s) => ({ color: s.color, pos: clamp(Math.round(s.pos), 0, 100) })),
    };
  }

  /** Хранит текущий открытый поповер внутри shadowRoot, чтобы не открывалось два сразу. */
  let activePopover = null;
  let activeCleanup = null;

  function closeActivePopover() {
    if (activeCleanup) {
      activeCleanup();
      activeCleanup = null;
    }
    if (activePopover && activePopover.parentNode) {
      activePopover.parentNode.removeChild(activePopover);
    }
    activePopover = null;
  }

  /**
   * Создаёт интерактивный блок HSV/RGBA (2D SV-поле, Hue, Alpha, R/G/B/A).
   * Переиспользуется и в режиме «Сплошной», и внутри конструктора градиентов.
   */
  function createHsvControls({ shadowRoot, initialColor, compact = false, onUpdate, onDone }) {
    let parsed = parseColor(initialColor);
    let hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
    let rgb = { r: parsed.r, g: parsed.g, b: parsed.b };
    let alpha = parsed.a;

    const root = document.createElement('div');
    root.style.display = 'flex';
    root.style.flexDirection = 'column';
    root.style.gap = '7px';

    const sv = document.createElement('div');
    sv.className = `cp-sv${compact ? ' cp-sv-compact' : ''}`;
    const svWhite = document.createElement('div');
    svWhite.className = 'cp-sv-white';
    const svBlack = document.createElement('div');
    svBlack.className = 'cp-sv-black';
    const svCursor = document.createElement('div');
    svCursor.className = 'cp-sv-cursor';
    sv.append(svWhite, svBlack, svCursor);

    const slidersRow = document.createElement('div');
    slidersRow.className = 'cp-sliders-row';
    const previewCircle = document.createElement('div');
    previewCircle.className = 'cp-preview-circle';
    const previewFill = document.createElement('div');
    previewFill.className = 'cp-preview-fill';
    previewCircle.appendChild(previewFill);

    const sliders = document.createElement('div');
    sliders.className = 'cp-sliders';

    const hueTrack = document.createElement('div');
    hueTrack.className = 'cp-track cp-track-hue';
    const hueThumb = document.createElement('div');
    hueThumb.className = 'cp-thumb';
    hueTrack.appendChild(hueThumb);

    const alphaTrack = document.createElement('div');
    alphaTrack.className = 'cp-track cp-track-alpha';
    const alphaGrad = document.createElement('div');
    alphaGrad.className = 'cp-track-alpha-grad';
    const alphaThumb = document.createElement('div');
    alphaThumb.className = 'cp-thumb';
    alphaTrack.append(alphaGrad, alphaThumb);

    sliders.append(hueTrack, alphaTrack);
    slidersRow.append(previewCircle, sliders);

    const grid = document.createElement('div');
    grid.className = 'cp-rgba-grid';
    const inputs = {};
    for (const [key, label, min, max, step] of [
      ['r', 'R', 0, 255, 1],
      ['g', 'G', 0, 255, 1],
      ['b', 'B', 0, 255, 1],
      ['a', 'A', 0, 1, 0.01],
    ]) {
      const wrap = document.createElement('div');
      wrap.className = 'cp-num-wrap';
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      inputs[key] = inp;
      const lbl = document.createElement('span');
      lbl.textContent = label;
      wrap.append(inp, lbl);
      grid.appendChild(wrap);
    }

    root.append(sv, slidersRow, grid);

    function currentCssString() {
      return formatColor({ ...rgb, a: alpha });
    }

    function syncUI(emit) {
      const pureHue = hsvToRgb(hsv.h, 1, 1);
      sv.style.background = `rgb(${pureHue.r}, ${pureHue.g}, ${pureHue.b})`;
      svCursor.style.left = `${hsv.s * 100}%`;
      svCursor.style.top = `${(1 - hsv.v) * 100}%`;
      hueThumb.style.left = `${(hsv.h / 360) * 100}%`;
      alphaThumb.style.left = `${alpha * 100}%`;
      alphaGrad.style.background = `linear-gradient(to right, rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0), rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 1))`;
      const cssStr = currentCssString();
      previewFill.style.background = cssStr;
      if (shadowRoot.activeElement !== inputs.r) inputs.r.value = String(rgb.r);
      if (shadowRoot.activeElement !== inputs.g) inputs.g.value = String(rgb.g);
      if (shadowRoot.activeElement !== inputs.b) inputs.b.value = String(rgb.b);
      if (shadowRoot.activeElement !== inputs.a) inputs.a.value = String(round2(alpha));
      if (emit && onUpdate) onUpdate(cssStr);
    }

    function bindDrag(track, updateFn) {
      const applyAtEvent = (e) => {
        const r = track.getBoundingClientRect();
        const x = clamp((e.clientX - r.left) / Math.max(1, r.width), 0, 1);
        const y = clamp((e.clientY - r.top) / Math.max(1, r.height), 0, 1);
        updateFn(x, y);
        syncUI(true);
      };
      track.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        applyAtEvent(e);
        const onMove = (ev) => applyAtEvent(ev);
        const onUp = () => {
          window.removeEventListener('pointermove', onMove, true);
          window.removeEventListener('pointerup', onUp, true);
          if (onDone) onDone(currentCssString());
        };
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onUp, true);
      });
    }

    bindDrag(sv, (x, y) => {
      hsv.s = x;
      hsv.v = 1 - y;
      rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
    });
    bindDrag(hueTrack, (x) => {
      hsv.h = x * 360;
      rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
    });
    bindDrag(alphaTrack, (x) => {
      alpha = round2(x);
    });

    for (const key of ['r', 'g', 'b']) {
      inputs[key].addEventListener('input', () => {
        rgb[key] = clamp(parseInt(inputs[key].value, 10) || 0, 0, 255);
        hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        syncUI(true);
      });
    }
    inputs.a.addEventListener('input', () => {
      const v = parseFloat(inputs.a.value);
      alpha = clamp(round2(Number.isFinite(v) ? v : 1), 0, 1);
      syncUI(true);
    });

    syncUI(false);

    return {
      root,
      getValue: currentCssString,
      setColor: (cssColor) => {
        parsed = parseColor(cssColor);
        rgb = { r: parsed.r, g: parsed.g, b: parsed.b };
        alpha = parsed.a;
        hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
        syncUI(false);
      },
    };
  }

  /**
   * Открывает поповер RGBA Color Picker (и опционально конструктор градиентов).
   */
  function openPopover({
    shadowRoot,
    anchorEl,
    initialValue,
    allowGradient = false,
    initialGradient = null,
    onChange,
    onCommit,
    onGradientChange,
    onGradientCommit,
  }) {
    closeActivePopover();

    const parsedGrad = allowGradient ? parseGradient(initialGradient || initialValue) : null;
    let mode = allowGradient && parsedGrad ? 'gradient' : 'solid';
    let grad = parsedGrad
      ? cloneGradient(parsedGrad)
      : cloneGradient(GRADIENT_PRESETS[0]);
    let selectedStopIdx = 0;

    const pop = document.createElement('div');
    pop.className = `cp-popover${allowGradient ? ' cp-wide' : ''}`;

    let savedSize = null;
    const positionPopover = () => {
      const rect = anchorEl.getBoundingClientRect();
      const panelNode = anchorEl.closest ? anchorEl.closest('.panel') : null;
      const refRect = panelNode ? panelNode.getBoundingClientRect() : rect;
      const isGrad = allowGradient && mode === 'gradient';
      const defaultW = isGrad ? 286 : 256;
      const popW = Math.min(savedSize?.width || defaultW, Math.max(240, window.innerWidth - 16));

      let left = refRect.left - popW - 10;
      if (left < 8) left = Math.min(window.innerWidth - popW - 8, refRect.right + 10);
      if (left < 8) left = Math.max(8, Math.round((window.innerWidth - popW) / 2));

      pop.classList.toggle('cp-is-gradient', isGrad);
      pop.style.width = `${Math.round(popW)}px`;

      if (isGrad) {
        const top = Math.max(8, Math.round(refRect.top));
        const maxH = Math.max(360, window.innerHeight - top - 12);
        const h = Math.max(380, Math.min(savedSize?.height || 555, maxH));
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${top}px`;
        pop.style.height = `${Math.round(h)}px`;
        pop.style.maxHeight = `${maxH}px`;
      } else {
        const estimatedH = 310;
        let top = panelNode ? refRect.top : rect.top - 10;
        if (top + estimatedH > window.innerHeight - 10) {
          top = Math.max(10, window.innerHeight - estimatedH - 10);
        }
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
        pop.style.height = savedSize?.height ? `${Math.round(savedSize.height)}px` : '';
        pop.style.maxHeight = `${window.innerHeight - 20}px`;
      }
    };

    const contentHost = document.createElement('div');
    contentHost.className = 'cp-content-host';
    contentHost.style.display = 'flex';
    contentHost.style.flexDirection = 'column';
    contentHost.style.gap = '8px';

    const footer = document.createElement('div');
    footer.className = 'cp-footer';
    const textPreview = document.createElement('input');
    textPreview.type = 'text';
    textPreview.className = 'cp-value-preview';
    const btnDone = document.createElement('button');
    btnDone.className = 'btn btn-sm btn-primary';
    btnDone.textContent = 'Готово';
    footer.append(textPreview, btnDone);

    let solidCtrl = null;
    let currentSolid = parsedGrad ? (initialValue && !parseGradient(initialValue) ? initialValue : '#131c31') : (initialValue || 'rgba(0, 0, 0, 1)');

    function emitSolid(commit) {
      if (onChange) onChange(currentSolid);
      if (commit && onCommit) onCommit(currentSolid);
    }

    function emitGrad(commit) {
      const css = formatGradient(grad);
      if (shadowRoot.activeElement !== textPreview) textPreview.value = css;
      if (onGradientChange) onGradientChange(css);
      if (commit && onGradientCommit) onGradientCommit(css);
    }

    function renderModeTabs() {
      if (!allowGradient) return null;
      const tabs = document.createElement('div');
      tabs.className = 'cp-mode-tabs';
      const buttons = [];
      for (const [id, title] of [
        ['solid', 'Сплошной'],
        ['gradient', 'Градиент'],
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.mode = id;
        b.className = `cp-mode-tab${mode === id ? ' active' : ''}`;
        b.textContent = title;
        b.addEventListener('click', () => {
          if (mode === id) return;
          mode = id;
          for (const btn of buttons) {
            btn.classList.toggle('active', btn.dataset.mode === mode);
          }
          renderContent();
          positionPopover();
          if (mode === 'gradient') emitGrad(true);
          else emitSolid(true);
        });
        buttons.push(b);
        tabs.appendChild(b);
      }
      return tabs;
    }

    function renderSolid() {
      solidCtrl = createHsvControls({
        shadowRoot,
        initialColor: currentSolid,
        compact: false,
        onUpdate: (css) => {
          currentSolid = css;
          if (shadowRoot.activeElement !== textPreview) textPreview.value = css;
          emitSolid(false);
        },
        onDone: (css) => {
          currentSolid = css;
          emitSolid(true);
        },
      });
      textPreview.value = currentSolid;
      contentHost.appendChild(solidCtrl.root);
    }

    function renderGradient() {
      const sec = document.createElement('div');
      sec.className = 'cp-grad-section';

      // 1. Полоса градиента с перетаскиваемыми стопами
      const barWrap = document.createElement('div');
      barWrap.className = 'cp-grad-bar-wrap';
      barWrap.title = 'Кликни по полосе, чтобы добавить точку цвета';
      const bar = document.createElement('div');
      bar.className = 'cp-grad-bar';
      const barFill = document.createElement('div');
      barFill.className = 'cp-grad-bar-fill';
      bar.appendChild(barFill);
      barWrap.appendChild(bar);
      sec.appendChild(barWrap);

      // 2. Тип (Linear / Radial / Conic) + Repeat + Угол / Позиция
      const controlsRow = document.createElement('div');
      controlsRow.className = 'cp-grad-controls';

      const typeRow = document.createElement('div');
      typeRow.className = 'cp-grad-row';
      const typeTabs = document.createElement('div');
      typeTabs.className = 'cp-grad-types';
      for (const [id, lbl] of [['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']]) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = `cp-grad-type-btn${grad.type === id ? ' active' : ''}`;
        tb.textContent = lbl;
        tb.addEventListener('click', () => {
          grad.type = id;
          renderContent();
          emitGrad(true);
        });
        typeTabs.appendChild(tb);
      }

      const repeatLabel = document.createElement('label');
      repeatLabel.className = `cp-repeat-toggle${grad.repeating ? ' active' : ''}`;
      repeatLabel.title = 'Повторяющийся градиент (repeating-*)';
      const repeatCb = document.createElement('input');
      repeatCb.type = 'checkbox';
      repeatCb.checked = Boolean(grad.repeating);
      repeatCb.addEventListener('change', () => {
        grad.repeating = repeatCb.checked;
        repeatLabel.classList.toggle('active', grad.repeating);
        // Если все стопы растянуты на 0..100%, мягко ужимаем диапазон при первом включении Repeat,
        // чтобы узор сразу было видно
        if (grad.repeating) {
          const maxPos = Math.max(...grad.stops.map((s) => s.pos));
          if (maxPos >= 95) {
            grad.stops.forEach((s) => { s.pos = Math.round(s.pos * 0.25); });
          }
        }
        renderContent();
        emitGrad(true);
      });
      repeatLabel.append(repeatCb, document.createTextNode('Repeat'));
      typeRow.append(typeTabs, repeatLabel);
      controlsRow.appendChild(typeRow);

      const paramRow = document.createElement('div');
      paramRow.className = 'cp-grad-row';

      if (grad.type === 'linear' || grad.type === 'conic') {
        const dial = document.createElement('div');
        dial.className = 'cp-angle-dial';
        dial.title = grad.type === 'conic' ? 'Крути мышкой для стартового угла (from)' : 'Крути мышкой для выбора угла';
        const dot = document.createElement('div');
        dot.className = 'cp-angle-dot';
        dial.appendChild(dot);

        const angleInput = document.createElement('input');
        angleInput.type = 'number';
        angleInput.min = '0';
        angleInput.max = '360';
        angleInput.className = 'cp-angle-input';
        angleInput.value = String(grad.angle);

        const syncDial = () => {
          const rad = ((grad.angle - 90) * Math.PI) / 180;
          dot.style.left = `${11 + Math.cos(rad) * 7.5}px`;
          dot.style.top = `${11 + Math.sin(rad) * 7.5}px`;
          if (shadowRoot.activeElement !== angleInput) angleInput.value = String(grad.angle);
        };
        syncDial();

        dial.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const updateFromEvent = (ev) => {
            const r = dial.getBoundingClientRect();
            const dx = ev.clientX - (r.left + r.width / 2);
            const dy = ev.clientY - (r.top + r.height / 2);
            const deg = (Math.round((Math.atan2(dy, dx) * 180) / Math.PI) + 90 + 360) % 360;
            grad.angle = deg;
            syncDial();
            updateBarAndHandles();
            emitGrad(false);
          };
          updateFromEvent(e);
          const onMove = (ev) => updateFromEvent(ev);
          const onUp = () => {
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', onUp, true);
            emitGrad(true);
          };
          window.addEventListener('pointermove', onMove, true);
          window.addEventListener('pointerup', onUp, true);
        });

        angleInput.addEventListener('input', () => {
          const v = parseInt(angleInput.value, 10);
          grad.angle = Number.isFinite(v) ? ((v % 360) + 360) % 360 : 0;
          syncDial();
          updateBarAndHandles();
          emitGrad(false);
        });
        angleInput.addEventListener('change', () => emitGrad(true));

        paramRow.append(dial, angleInput);
      }

      if (grad.type === 'radial' || grad.type === 'conic') {
        const posSelect = document.createElement('select');
        posSelect.className = 'select-input';
        posSelect.style.flex = '1';
        posSelect.title = 'Позиция центра градиента';
        for (const p of ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top right', 'bottom left', 'bottom right']) {
          const o = document.createElement('option');
          o.value = p;
          o.textContent = p;
          if ((grad.position || 'center') === p) o.selected = true;
          posSelect.appendChild(o);
        }
        posSelect.addEventListener('change', () => {
          grad.position = posSelect.value;
          updateBarAndHandles();
          emitGrad(true);
        });
        paramRow.appendChild(posSelect);
      }

      controlsRow.appendChild(paramRow);
      sec.appendChild(controlsRow);

      // 3. Пресеты градиентов
      const presetsRow = document.createElement('div');
      presetsRow.className = 'cp-grad-presets';
      for (const preset of GRADIENT_PRESETS) {
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = 'cp-grad-preset';
        pBtn.style.background = formatGradient(preset);
        pBtn.addEventListener('click', () => {
          grad = cloneGradient(preset);
          selectedStopIdx = 0;
          renderContent();
          emitGrad(true);
        });
        presetsRow.appendChild(pBtn);
      }
      sec.appendChild(presetsRow);

      // 4. HSV/RGBA редактор для активного стопа
      if (selectedStopIdx >= grad.stops.length) selectedStopIdx = grad.stops.length - 1;
      const hsvCtrl = createHsvControls({
        shadowRoot,
        initialColor: grad.stops[selectedStopIdx].color,
        compact: true,
        onUpdate: (cssColor) => {
          grad.stops[selectedStopIdx].color = cssColor;
          updateBarAndHandles();
          const row = stopsList.children[selectedStopIdx];
          if (row) {
            const sw = row.querySelector('.cp-stop-swatch');
            const inp = row.querySelector('.cp-stop-color');
            if (sw) sw.style.background = cssColor;
            if (inp && shadowRoot.activeElement !== inp) inp.value = cssColor;
          }
          emitGrad(false);
        },
        onDone: (cssColor) => {
          grad.stops[selectedStopIdx].color = cssColor;
          emitGrad(true);
        },
      });
      hsvCtrl.root.style.flexShrink = '0';
      const stopCtrl = hsvCtrl;
      sec.appendChild(stopCtrl.root);

      // 5. Список стопов (вертикальный)
      const stopsHeader = document.createElement('div');
      stopsHeader.className = 'cp-stops-title';
      stopsHeader.appendChild(document.createTextNode('Точки градиента (Stops)'));
      const btnAddStop = document.createElement('button');
      btnAddStop.type = 'button';
      btnAddStop.className = 'btn btn-sm';
      btnAddStop.textContent = '+ Стоп';
      btnAddStop.addEventListener('click', () => {
        const pos = 50;
        grad.stops.push({ color: interpolateStopColor(grad.stops, pos), pos });
        selectedStopIdx = grad.stops.length - 1;
        renderContent();
        emitGrad(true);
      });
      stopsHeader.appendChild(btnAddStop);
      sec.appendChild(stopsHeader);

      const stopsList = document.createElement('div');
      stopsList.className = 'cp-stops-list';
      sec.appendChild(stopsList);

      function updateBarAndHandles() {
        const sortedForBar = [...grad.stops].sort((a, b) => a.pos - b.pos);
        barFill.style.background = `linear-gradient(90deg, ${sortedForBar.map((s) => `${s.color} ${s.pos}%`).join(', ')})`;
        Array.from(barWrap.querySelectorAll('.cp-grad-handle')).forEach((h) => h.remove());
        grad.stops.forEach((stop, idx) => {
          const handle = document.createElement('button');
          handle.type = 'button';
          handle.className = `cp-grad-handle${idx === selectedStopIdx ? ' active' : ''}`;
          handle.style.left = `${clamp(stop.pos, 0, 100)}%`;
          handle.style.background = stop.color;
          handle.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (selectedStopIdx !== idx) {
              selectedStopIdx = idx;
              stopCtrl.setColor(stop.color);
              highlightActiveStopRow();
            }
            const onMove = (ev) => {
              const r = bar.getBoundingClientRect();
              const pct = clamp(Math.round(((ev.clientX - r.left) / Math.max(1, r.width)) * 100), 0, 100);
              stop.pos = pct;
              handle.style.left = `${pct}%`;
              const sorted = [...grad.stops].sort((a, b) => a.pos - b.pos);
              barFill.style.background = `linear-gradient(90deg, ${sorted.map((s) => `${s.color} ${s.pos}%`).join(', ')})`;
              const row = stopsList.children[idx];
              if (row) {
                const posInp = row.querySelector('.cp-stop-pos');
                if (posInp) posInp.value = String(pct);
              }
              emitGrad(false);
            };
            const onUp = () => {
              window.removeEventListener('pointermove', onMove, true);
              window.removeEventListener('pointerup', onUp, true);
              emitGrad(true);
            };
            window.addEventListener('pointermove', onMove, true);
            window.addEventListener('pointerup', onUp, true);
          });
          barWrap.appendChild(handle);
        });
      }

      // Клик по пустой полосе добавляет новый стоп
      barWrap.addEventListener('pointerdown', (e) => {
        if (e.target.classList && e.target.classList.contains('cp-grad-handle')) return;
        const r = bar.getBoundingClientRect();
        const pct = clamp(Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * 100), 0, 100);
        grad.stops.push({ color: interpolateStopColor(grad.stops, pct), pos: pct });
        selectedStopIdx = grad.stops.length - 1;
        renderContent();
        emitGrad(true);
      });

      function highlightActiveStopRow() {
        Array.from(stopsList.children).forEach((el, i) => el.classList.toggle('active', i === selectedStopIdx));
        Array.from(barWrap.querySelectorAll('.cp-grad-handle')).forEach((h, i) => h.classList.toggle('active', i === selectedStopIdx));
      }

      function renderStopRows() {
        stopsList.textContent = '';
        grad.stops.forEach((stop, idx) => {
          const row = document.createElement('div');
          row.className = `cp-stop-row${idx === selectedStopIdx ? ' active' : ''}`;
          row.addEventListener('click', () => {
            selectedStopIdx = idx;
            stopCtrl.setColor(stop.color);
            highlightActiveStopRow();
          });

          const sw = document.createElement('button');
          sw.type = 'button';
          sw.className = 'cp-stop-swatch';
          sw.style.background = stop.color;

          const colorInp = document.createElement('input');
          colorInp.type = 'text';
          colorInp.className = 'cp-stop-color';
          colorInp.value = stop.color;
          colorInp.addEventListener('change', (e) => {
            e.stopPropagation();
            stop.color = colorInp.value.trim() || '#000000';
            sw.style.background = stop.color;
            if (idx === selectedStopIdx) stopCtrl.setColor(stop.color);
            updateBarAndHandles();
            emitGrad(true);
          });

          const posInp = document.createElement('input');
          posInp.type = 'number';
          posInp.min = '0';
          posInp.max = '100';
          posInp.className = 'cp-stop-pos';
          posInp.value = String(stop.pos);
          posInp.addEventListener('input', (e) => {
            e.stopPropagation();
            stop.pos = clamp(parseInt(posInp.value, 10) || 0, 0, 100);
            updateBarAndHandles();
            emitGrad(false);
          });
          posInp.addEventListener('change', () => emitGrad(true));

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'cp-stop-del';
          delBtn.textContent = '×';
          delBtn.disabled = grad.stops.length <= 2;
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (grad.stops.length <= 2) return;
            grad.stops.splice(idx, 1);
            selectedStopIdx = Math.max(0, Math.min(selectedStopIdx, grad.stops.length - 1));
            renderContent();
            emitGrad(true);
          });

          row.append(sw, colorInp, posInp, delBtn);
          stopsList.appendChild(row);
        });
      }

      updateBarAndHandles();
      renderStopRows();
      textPreview.value = formatGradient(grad);
      contentHost.appendChild(sec);
    }

    function renderContent() {
      contentHost.textContent = '';
      if (mode === 'gradient' && allowGradient) {
        renderGradient();
      } else {
        renderSolid();
      }
    }

    btnDone.addEventListener('click', () => {
      if (mode === 'gradient' && allowGradient) emitGrad(true);
      else emitSolid(true);
      closeActivePopover();
    });

    textPreview.addEventListener('change', () => {
      const val = textPreview.value.trim();
      const maybeGrad = allowGradient ? parseGradient(val) : null;
      if (maybeGrad) {
        mode = 'gradient';
        grad = cloneGradient(maybeGrad);
        selectedStopIdx = 0;
        renderContent();
        emitGrad(true);
      } else {
        mode = 'solid';
        const next = parseColor(val);
        currentSolid = formatColor(next);
        renderContent();
        emitSolid(true);
      }
    });

    const dragHandle = document.createElement('div');
    dragHandle.className = 'cp-drag-handle';
    const dragTitle = document.createElement('span');
    dragTitle.textContent = allowGradient ? '⋮⋮ Цвет / Градиент' : '⋮⋮ Цвет (RGBA)';
    const dragClose = document.createElement('button');
    dragClose.type = 'button';
    dragClose.className = 'btn btn-sm btn-icon';
    dragClose.textContent = '×';
    dragClose.title = 'Закрыть';
    dragClose.addEventListener('click', (e) => {
      e.stopPropagation();
      if (mode === 'gradient' && allowGradient) emitGrad(true);
      else emitSolid(true);
      closeActivePopover();
    });
    dragHandle.append(dragTitle, dragClose);

    dragHandle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = pop.getBoundingClientRect();
      const origX = rect.left;
      const origY = rect.top;
      const onMove = (ev) => {
        const nextX = Math.max(8, Math.min(origX + (ev.clientX - startX), window.innerWidth - 120));
        const nextY = Math.max(8, Math.min(origY + (ev.clientY - startY), window.innerHeight - 60));
        pop.style.left = `${Math.round(nextX)}px`;
        pop.style.top = `${Math.round(nextY)}px`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
    });

    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'cp-resize-br';
    resizeHandle.title = 'Потяни, чтобы изменить размер (двойной клик — сброс)';
    resizeHandle.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      savedSize = null;
      positionPopover();
    });
    resizeHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = pop.getBoundingClientRect();
      const origW = rect.width;
      const origH = rect.height;
      const onMove = (ev) => {
        const maxW = Math.max(248, Math.min(560, window.innerWidth - rect.left - 8));
        const maxH = Math.max(320, window.innerHeight - rect.top - 8);
        const nextW = Math.round(Math.max(248, Math.min(origW + (ev.clientX - startX), maxW)));
        const nextH = Math.round(Math.max(320, Math.min(origH + (ev.clientY - startY), maxH)));
        savedSize = { width: nextW, height: nextH };
        pop.style.width = `${nextW}px`;
        pop.style.height = `${nextH}px`;
        pop.style.maxHeight = `${maxH}px`;
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
    });

    pop.appendChild(dragHandle);
    const modeTabs = renderModeTabs();
    if (modeTabs) pop.appendChild(modeTabs);
    pop.append(contentHost, footer, resizeHandle);
    shadowRoot.appendChild(pop);
    activePopover = pop;
    renderContent();
    positionPopover();

    const onOutsideClick = (e) => {
      const path = e.composedPath ? e.composedPath() : [e.target];
      if (path.includes(pop) || path.includes(anchorEl)) return;
      if (mode === 'gradient' && allowGradient) emitGrad(true);
      else emitSolid(true);
      closeActivePopover();
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeActivePopover();
      }
    };
    setTimeout(() => {
      document.addEventListener('pointerdown', onOutsideClick, true);
      document.addEventListener('keydown', onKeyDown, true);
    }, 0);
    activeCleanup = () => {
      document.removeEventListener('pointerdown', onOutsideClick, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }

  /**
   * Создаёт компактное поле цвета (свотч с прозрачностью + текстовый инпут).
   * Если allowGradient=true, в поповере появляется вкладка «Градиент».
   */
  function createColorField({
    shadowRoot,
    value,
    allowGradient = false,
    gradientValue = null,
    onInput,
    onCommit,
    onGradientInput,
    onGradientCommit,
  }) {
    const field = document.createElement('div');
    field.className = 'cp-field';

    const hasGrad = allowGradient && Boolean(parseGradient(gradientValue || value));
    const displayBg = hasGrad ? (gradientValue || value) : (value || 'transparent');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cp-swatch-btn';
    btn.title = allowGradient ? 'Открыть палитру цвета или градиента' : 'Открыть палитру цвета (RGBA)';
    const fill = document.createElement('span');
    fill.className = 'cp-swatch-fill';
    fill.style.background = displayBg;
    btn.appendChild(fill);

    const text = document.createElement('input');
    text.type = 'text';
    text.className = 'text-input';
    text.style.flex = '1';
    text.style.minWidth = '0';
    text.value = hasGrad ? (gradientValue || value) : (value || '');

    let currentGrad = hasGrad ? (gradientValue || value) : null;
    let currentSolid = hasGrad ? (value && !parseGradient(value) ? value : '') : (value || '');

    const setValue = (v) => {
      const next = String(v ?? '');
      text.value = next;
      fill.style.background = next || 'transparent';
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPopover({
        shadowRoot,
        anchorEl: btn,
        initialValue: currentSolid || 'rgba(0, 0, 0, 1)',
        allowGradient,
        initialGradient: currentGrad,
        onChange: (cssColor) => {
          currentSolid = cssColor;
          currentGrad = null;
          setValue(cssColor);
          if (onInput) onInput(cssColor);
        },
        onCommit: (cssColor) => {
          currentSolid = cssColor;
          currentGrad = null;
          setValue(cssColor);
          if (onCommit) onCommit(cssColor);
        },
        onGradientChange: (cssGrad) => {
          currentGrad = cssGrad;
          setValue(cssGrad);
          if (onGradientInput) onGradientInput(cssGrad);
        },
        onGradientCommit: (cssGrad) => {
          currentGrad = cssGrad;
          setValue(cssGrad);
          if (onGradientCommit) onGradientCommit(cssGrad);
        },
      });
    });

    text.addEventListener('change', () => {
      const next = text.value.trim();
      if (allowGradient && parseGradient(next)) {
        currentGrad = next;
        fill.style.background = next;
        if (onGradientInput) onGradientInput(next);
        if (onGradientCommit) onGradientCommit(next);
      } else {
        currentGrad = null;
        currentSolid = next;
        fill.style.background = next || 'transparent';
        if (onInput) onInput(next);
        if (onCommit) onCommit(next);
      }
    });

    field.append(btn, text);
    return { root: field, setValue };
  }

  window.__UIAnnotatorColorPicker = {
    CSS: COLOR_PICKER_CSS,
    parseColor,
    formatColor,
    parseGradient,
    formatGradient,
    createColorField,
    closeActivePopover,
  };
})();
