<div align="center">
  <img src="./icons/icon-256.png" alt="MCP Design Studio" width="112" height="112" />
  <h1>🎨 MCP Design Studio — Visual UI Studio for Vibe Coding</h1>
  <p>
    <strong>A live visual "browser → code" bridge for AI agents on top of the official Firefox MCP.</strong><br/>
    Click any block in Firefox → leave a comment or tweak styles like Figma → tell your agent <em>"grab my edits"</em> → it applies clean CSS diffs to your codebase and verifies Before/After screenshots.
  </p>

  <p>
    <a href="https://aoanima.github.io/mcp-design-studio/">🌐 Project Website (GitHub Pages)</a> ·
    <a href="https://aoanima.github.io/mcp-design-studio/demo.html">🧪 Live Demo Sandbox</a> ·
    <a href="https://github.com/AoAnima/mcp-design-studio/releases/latest">📦 Download .xpi</a>
  </p>

  <p>
    🌐 <a href="./README.md">Русский</a> | <strong>English</strong> | <a href="./README.cn.md">中文</a>
  </p>
</div>

---

## 🔥 Two Workflows — Zero Friction

Stop explaining *"the padding on the third card looks slightly off"* in plain text. Regular annotators only drop text pins. **MCP Design Studio** gives you two modes:

1. **Lazy Mode (text only):** click any block (or pick a container like `<main>` / `<section>` from the clean DOM Tree) and write *"make this tighter and remove the button"*. Your agent receives the exact CSS selector, HTML snippet, bounding box, and comment.
2. **Art-Director Mode (visual CSS diff):** dial in colors, gradients, multi-layer shadows, or Flexbox/Grid right on the live page — your agent reads a clean `before → after` diff and transfers the exact values into source code.

---

## ⚡ How It Compares

| Feature | **MCP Design Studio (AoAnima)** | Plain Pin Annotators | Proxy Annotators | DevTools / Playwright |
|---|:---:|:---:|:---:|:---:|
| Pick a block & leave a text comment | ✅ | ✅ | ✅ | ❌ |
| Live CSS tweaking (shadows, gradients, Grid/Flex) | ✅ | ❌ | ❌ | Manual, no export |
| Clean `before → after` diff for AI agents | ✅ | ❌ | ❌ | ❌ |
| Runs on official `@mozilla/firefox-mcp` | ✅ *(zero extra servers)* | Custom server | Custom proxy | Custom server |
| Clean DOM Tree for occluded containers | ✅ | ❌ | ❌ | Full DevTools only |
| Agent hides UI, verifies Before/After & clears pins | ✅ | ❌ | ❌ | ❌ |

---

## 🧠 Why an External Browser via MCP Beats the Built-in Browser in Google Antigravity

Google Antigravity includes a built-in browser agent, but for iterative UI/CSS design work, pairing an **external Firefox (or Chrome) via MCP + MCP Design Studio** has concrete technical advantages:

1. **Direct tool calls instead of a separate browser subagent (faster & far fewer tokens).** Antigravity's built-in browser delegates each task to a separate subagent that runs its own loop of screenshots, clicks, and text summaries. Official `@mozilla/firefox-mcp` gives the main agent direct synchronous access — a single `evaluate_script` call reads the entire structured JSON payload in milliseconds with zero subagent overhead.
2. **Exact CSS diffs (`before → after`) instead of guessing from screenshots.** Rather than asking the AI to eyeball padding, gradients, or multi-layer shadows from an image, the agent receives the exact CSS selector, DOM snippet, bounding box, and clean `before → after` diff directly from the live page.
3. **Native Sidebar (`Alt + Shift + S`) & one-click "✓ Apply" signal.** The studio runs inside Firefox's native Sidebar (and Chrome's Side Panel) without covering your layout. Clicking **"✓ Apply"** emits `[data-agent-apply-signal="true"]`, which the agent catches immediately via `wait_for` — no need to type prompts in chat on every tweak.
4. **Persistent profile for real side-by-side collaboration.** Using `--profilePath` preserves the extension, themes, panel sizes, and local dev sessions across restarts. You design smoothly in a full browser window like Figma while the agent transfers your exact values straight into source code.

---

## 📸 Screenshots

### DOM Tree + Grid Controls with `▲ / ▼` Stepper (`Slate Dark`)
![DOM Tree and Grid Controls](docs/screenshots/01-overview-grid-dom.png)

### Full-Height Gradient Builder (`Linear / Radial / Conic + Repeat`) + Grid Item (`Synthwave '84`)
![Gradient Builder and Synthwave '84](docs/screenshots/02-gradient-synthwave.png)

### Flexbox & Flex Item Controls (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`) (`Pale Mint`)
![Flexbox and Flex Item in Pale Mint](docs/screenshots/03-flex-item-mint.png)

### Multi-layer `box-shadow` Builder (`Light`)
![Multi-layer Shadow Builder in Light theme](docs/screenshots/04-shadow-light.png)

---

## 🧩 What's Inside

- **Clean Collapsible DOM Tree (`DOM ▸`):** collapses into the top-left corner, hides `style="..."` clutter and script tags, shows `flex` / `grid` / `#1` badges, instant filter, and one-click selection of occluded containers.
- **DevTools-Style HSV / RGBA Color Picker:** 2D SV square, `Hue`, checkerboard `Alpha`, `R / G / B / A` inputs — background alpha never fades child text.
- **Full-Height Vertical Gradient Builder:** `Linear`, `Radial`, `Conic` + `Repeat`, draggable stops, angle dial (`deg`), origin selector, and 8 presets.
- **Multi-layer `box-shadow` Builder:** unlimited layers, toggle/duplicate/delete, `inset`, `X / Y / Blur / Spread`, per-layer RGBA color, and 4 presets (`Soft`, `Deep`, `Neon`, `Inset`).
- **Context-Aware Flexbox & Grid:** dedicated controls for both containers (`▲ / ▼` column/row stepper, gaps, alignment) and child items (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`, `grid-column`, `grid-row`).
- **Smart Typography Hint:** detects nested elements that override `font-size` and offers one-click target switching.
- **4 UI Themes (`⚙`):** `Slate Dark`, `Synthwave '84`, `Light`, `Pale Mint` (persisted globally).
- **All 3 Panels Are Draggable** and fully isolated inside **Shadow DOM**.

---

## 🚀 Quick Start (2 Minutes)

### 1. Install Official Firefox MCP

No custom backend needed — powered by Mozilla's official [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) (`MIT OR Apache-2.0`):

```bash
bun install -g @mozilla/firefox-mcp
# or via npm:
npm install -g @mozilla/firefox-mcp
```

### 2. Add to Your AI Client's MCP Config

Add to `mcp_config.json` (see [mcp_config.example.json](./mcp_config.example.json)):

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

### 3. Install the Extension in Firefox

- **Permanent (signed `.xpi`):** download `ui-annotator-firefox.xpi` from [Releases](https://github.com/AoAnima/mcp-design-studio/releases/latest) and drag it into Firefox (or **Add-ons and themes → ⚙ → Install Add-on From File…**).
- **Automatic via AI Agent (Firefox MCP):**
  ```json
  { "type": "path", "path": "/absolute/path/to/mcp-design-studio" }
  ```
- **Temporary from source:** open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → `manifest.json`.

### 4. Try the Sandbox

Open the [Live Demo on GitHub Pages](https://aoanima.github.io/mcp-design-studio/demo.html) or serve locally:

**Bun** *(recommended, zero dependencies)*:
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

---

## 🎮 Workflow & Hotkeys

| Shortcut | Action |
|---|---|
| `Alt + Shift + E` | Toggle element picker |
| `Alt + Shift + H` | Hide / show all panels and pins |
| `Shift + click` in DOM Tree | Rebind the active pin to another container |
| `Esc` | Exit picker / close color popover |

---

## 🤖 Ready-to-Use AI Agent Rule (Antigravity / Cursor / Claude)

Drop this into your project's `AGENTS.md`, `CLAUDE.md`, or `.cursorrules`:

```markdown
## UI Feedback via Firefox MCP (MCP Design Studio)
When the user asks to read/apply UI feedback from Firefox:
1. Call `evaluate_script` to read:
   `() => JSON.parse(document.getElementById('__agent_ui_feedback')?.textContent || 'null')`
2. Inspect each pin's `selector`, `comment`, `styleChanges` (`from -> to`), and `element.htmlSnippet`.
3. For clean verification screenshots, hide overlays via:
   `() => window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', { detail: JSON.stringify({ action: 'setOverlay', visible: false }) }))`
   and call `screenshot_page` (optionally toggle `{ action: 'previewMode', mode: 'original' | 'modified' }`).
4. Apply changes to the real source files, verify, and clear accepted pins with:
   `() => window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', { detail: JSON.stringify({ action: 'clearPins', restoreStyles: false }) }))`
```

---

## ⚠️ License

- **MCP Design Studio (UI Annotator)** is licensed under the **[PolyForm Noncommercial License 1.0.0](./LICENSE)** — free for personal, educational, research, and open-source use; **commercial use is prohibited** without explicit written permission from the author (`AoAnima`).
- Upstream MCP server [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) — © Mozilla, `MIT OR Apache-2.0`.
