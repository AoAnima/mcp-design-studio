# MCP Design Studio Antigravity (MCP Дизайн студия Антигравити)

> **A live visual "browser → code" bridge for AI agents.** Pick blocks directly on any web page in Firefox, tweak styles, gradients, shadows, and layouts in a streamlined DevTools-like overlay, leave comments — and let your AI agent read the clean CSS diff via **Firefox MCP**, capture Before/After screenshots, and apply the changes to your source code.

🌐 **Language / Язык:** [Русский](./README.md) | **English** | [中文](./README.cn.md) | [中文](./README.cn.md)

---

## Why Use It

Instead of writing long descriptions like *"make the second card slightly rounder, add a soft glow, and adjust the spacing"*, you simply:

1. Select any element directly in Firefox (click on the page or pick it from the collapsible **DOM Tree** on the left).
2. Tweak compact sliders, **RGBA colors**, **gradients**, **multi-layer shadows**, **Flexbox / Grid** layouts, and leave a comment.
3. Ask your agent: *"read my feedback from Firefox and apply it."*

Your agent receives the exact CSS selector, HTML snippet, bounding box, comment, and a **clean diff (`before → after`)** — zero build step, zero copy-paste, zero changes required in the MCP server itself.

---

## Screenshots

### DOM Tree + Grid Controls (Slate Dark theme)
![DOM Tree and Grid Controls](docs/screenshots/01-overview-grid-dom.png)

### Gradient Builder (`Linear / Radial / Conic + Repeat`) + Grid Item (Synthwave '84 theme)
![Gradient Builder and Synthwave '84 theme](docs/screenshots/02-gradient-synthwave.png)

### Flexbox Container & Flex Item Controls (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`) (Pale Mint theme)
![Flexbox and Flex Item in Pale Mint theme](docs/screenshots/03-flex-item-mint.png)

### Multi-layer `box-shadow` Builder (Light theme)
![Multi-layer Shadow Builder in Light theme](docs/screenshots/04-shadow-light.png)

---

## Features

- **Element Picker & Numbered Pins (`#1`, `#2`, ...):** hover highlight with `W×H` dimensions that mirrors the element's `border-radius`.
- **Collapsible Left DOM Tree (`DOM ▸`):**
  - clean `tag #id .class` hierarchy **without inline style clutter or technical tags**;
  - **`flex`**, **`grid`**, and active pin **`#1`** badges;
  - instant search/filter bar;
  - one-click selection of occluded containers such as `<main>`, `<section>`, or `<header>`;
  - `Shift+click` or `⇄` button to replace the element of the currently active pin.
- **Compact Single-Row Style Panel (isolated in Shadow DOM):**
  - `border-radius`, `padding`, `margin` (unified or 4 corners/sides via `⊞`), `gap`;
  - sizing (`width`, `height`, `max-width`), border, element opacity;
  - typography (`font-size`, `font-weight`, `line-height`, `text-align`) with a smart warning and quick-pick chips whenever nested elements override `font-size`;
  - automatic discovery of extra CSS rules **actually applied on the page** (`document.styleSheets` + inline).
- **DevTools-style RGBA / HSV Color Picker:**
  - 2D SV square, `Hue` and `Alpha` sliders over a checkerboard, `R / G / B / A` inputs.
  - Background alpha modifies **only the background color**, leaving child elements crisp.
- **Full-Height Vertical Gradient Builder:**
  - `Linear`, `Radial`, `Conic` + **`Repeat`** (`repeating-*-gradient`);
  - interactive bar with draggable stops (click anywhere on the bar to insert an interpolated stop);
  - draggable angle dial (`deg`) and radial/conic origin selector;
  - 8 built-in presets.
- **Multi-layer `box-shadow` Builder:**
  - unlimited layers, enable/disable toggle, duplicate, delete, `inset`, `X / Y / Blur / Spread`, per-layer RGBA color, and 4 presets (`Soft`, `Deep`, `Neon`, `Inset`).
- **Context-Aware Flexbox & Grid Sections:**
  - containers: **`Flexbox`** and **`Grid`** (with `▲ / ▼` column/row count stepper);
  - child items: **`Flex Item`** (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`) and **`Grid Item`** (`grid-column`, `grid-row`, `justify-self`, `align-self`).
- **4 UI Themes (`⚙` Settings Tab):** `Slate Dark`, `Synthwave '84`, `Light`, `Pale Mint` — persisted globally via `browser.storage.local`.
- **All 3 Panels Are Draggable:** DOM Tree, Color/Gradient popover, and the main inspector panel.
- **Scroll Preservation** when changing dropdowns/controls.
- **Before / After Toggle**, URL-scoped persistence via `browser.storage.local`, and JSON export/copy.

---

## Project Structure

```text
.
├── manifest.json             # Firefox WebExtension manifest (MV2)
├── background.js             # Toolbar icon, hotkeys, and pin count badge
├── content/
│   ├── styles_helper.js      # Style schemas, selectors, Flexbox/Grid, CSS rule scanner
│   ├── color_picker.js       # HSV/RGBA Color Picker + Gradient Builder
│   ├── shadow_editor.js      # Multi-layer box-shadow Builder
│   ├── dom_tree.js           # Collapsible left DOM Tree panel
│   └── annotator.js          # Main overlay, picker, themes, and MCP bridge
├── icons/icon.svg            # Extension icon
├── demo.html                 # Interactive sandbox (Grid + Flexbox)
├── mcp_config.example.json   # Sample @mozilla/firefox-mcp config
└── docs/screenshots/         # UI screenshots
```

---

## Installation Guide

### 1. Install the Official Firefox MCP Server

This project pairs with the official open-source Mozilla package [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) (`MIT OR Apache-2.0`).

> **Note:** `@mozilla/firefox-mcp` is not vendored into this repository to avoid duplicating upstream code and dependencies — install it directly via Bun or npm.

With **Bun** (recommended):
```bash
bun install -g @mozilla/firefox-mcp
```

Or with **npm**:
```bash
npm install -g @mozilla/firefox-mcp
```

### 2. Configure the MCP Server in Your AI Client

Add the entry below to your MCP config (see [mcp_config.example.json](./mcp_config.example.json)):

```json
{
  "mcpServers": {
    "firefox": {
      "command": "firefox-mcp",
      "args": [
        "--toolPreset", "developer",
        "--acceptInsecureCerts",
        "--viewport", "1440x900"
      ]
    }
  }
}
```

If Firefox Developer Edition is installed in a custom location, pass `--firefoxPath "/path/to/firefox"`.

### 3. Load the Extension into Firefox

**Option A — permanent install of signed `.xpi` (recommended):**
1. Download **`ui-annotator-firefox.xpi`** from [Releases](https://github.com/AoAnima/MCP-Design-Studio-Antigravity/releases/latest) (signed by Mozilla AMO, `channel=unlisted`).
2. Drag it into Firefox or open **Add-ons and themes → ⚙ → Install Add-on From File…**

**Option B — automatically via AI Agent (Firefox MCP):**
Call the `install_extension` tool:
```json
{
  "type": "path",
  "path": "/absolute/path/to/repo"
}
```
(On Windows: `"e:\\firefox-ui-annotator"`.)

**Option C — temporary load from source in Firefox:**
1. Navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json` from the repository root.

### 4. Try the Interactive Demo

Serve the folder over HTTP using your preferred runtime (Firefox restricts content scripts on `file://` URLs by default):

**Bun** (recommended, zero dependencies):
```bash
bun -e "Bun.serve({ port: 8765, hostname: '127.0.0.1', fetch: req => new Response(Bun.file('.' + (new URL(req.url).pathname === '/' ? '/demo.html' : new URL(req.url).pathname))) }); console.log('http://127.0.0.1:8765/demo.html')"
```

**Node.js:**
```bash
npx serve -l 8765 .
```

**Python:**
```bash
python -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/demo.html` and press **`Alt+Shift+E`** (or click the toolbar icon).

---

## Hotkeys

| Shortcut | Action |
|---|---|
| `Alt+Shift+E` | Toggle element picker |
| `Alt+Shift+H` | Hide / show overlay and panels (for clean screenshots) |
| `Esc` | Exit picker / close color popover |
| `Shift+click` in DOM Tree | Replace the currently active pin's element |

---

## Agent Communication Protocol (MCP)

### Reading Feedback
The extension keeps a live JSON snapshot inside `<script type="application/json" id="__agent_ui_feedback">`:
```js
() => JSON.parse(document.getElementById('__agent_ui_feedback').textContent)
```

### Sending Commands to the Extension
Use `evaluate_script` with a JSON string in `event.detail` (cleanly bypasses Firefox Xray wrappers):
```js
() => {
  window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', {
    detail: JSON.stringify({ action: 'setOverlay', visible: false })
  }));
}
```

Supported commands:
- `{ action: "setOverlay", visible: true | false }` — hide/show markers and panels
- `{ action: "setPicker", active: true | false }` — toggle element picker
- `{ action: "previewMode", mode: "original" | "modified" }` — switch **Before / After** view
- `{ action: "focusPin", id: 1, openPanel: false }` — scroll to pin `#id`
- `{ action: "clearPins", restoreStyles: false | true }` — clear pins after applying changes

---

## License

- **UI Annotator / MCP Design Studio Antigravity** — [PolyForm Noncommercial License 1.0.0](./LICENSE) (**commercial use is prohibited** without explicit written permission from the author).
- Upstream MCP server [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) — © Mozilla, `MIT OR Apache-2.0`.
