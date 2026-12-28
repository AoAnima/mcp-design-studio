# MCP 设计工作室 Antigravity（MCP Design Studio Antigravity）

> **面向 AI 代理的实时“浏览器 → 代码”可视化桥梁。** 直接在 Firefox 页面上选中区块，像轻量版 DevTools 一样调整样式、渐变、阴影和布局，留下备注——然后让 AI 代理通过 **Firefox MCP** 读取干净的 diff，截取“修改前 / 修改后”截图，并把改动落到源代码中。

🌐 **Language / 语言：** [Русский](./README.md) | [English](./README.en.md) | **中文**

---

## 为什么需要它

不用再写冗长的文字说明，比如*“把第二张卡片做得更圆一点，加一点柔和阴影，再把上边距调一下”*，你只需要：

1. 直接在 Firefox 中选中区块（点击页面元素，或通过左侧的 **DOM 树** 选择）。
2. 拖动紧凑的滑块，调整 **RGBA 颜色**、**渐变**、**阴影**、**Flexbox/Grid**，并留下备注。
3. 在聊天中对代理说：*“从 Firefox 获取我的修改并应用。”*

代理会拿到精确的 CSS 选择器、HTML 片段、元素坐标、备注以及**干净的 diff（`before → after`）**——无需手动复制粘贴，无需构建，也无需修改 MCP 服务器本身。

---

## 为什么在 Google Antigravity 中使用外部浏览器 + MCP 比内置浏览器更高效

Google Antigravity 自带内置浏览器代理，但在高频 UI/CSS 调试场景下，**外部 Firefox（或 Chrome）+ MCP + MCP Design Studio** 具有明显的工程优势：

1. **直接同步调用，无需经过独立子代理（更快且大幅节省 Token）。** Antigravity 内置浏览器需要把任务委派给独立的浏览器子代理，每次交互都要经历截图、点击和文本转述循环。而官方 `@mozilla/firefox-mcp` 让主代理直接同步访问页面：一次 `evaluate_script` 即可在毫秒内读取完整的结构化 JSON，零子代理开销。
2. **精确的 CSS Diff（`before → after`），而不是靠截图猜样式。** 代理无需从截图“目测”圆角、渐变或阴影参数，而是直接拿到准确的 CSS 选择器、DOM 片段、元素坐标和干净的 `before → after` 差异并写入源码。
3. **原生侧边栏（`Alt + Shift + S`）与一键「✓ 应用」信号。** 面板直接嵌入 Firefox 原生 Sidebar（或 Chrome Side Panel），不遮挡页面内容；点击 **「✓ 应用」** 后会触发 `[data-agent-apply-signal="true"]` 信号，代理通过 `wait_for` 立即捕获并应用改动，无需每次切回聊天框输入指令。
4. **持久化配置文件，真正的人机同窗协作。** 配合 `--profilePath` 可在重启后保留扩展、主题、面板尺寸和本地登录态——你可以在完整浏览器窗口中像用 Figma 一样调样式，代理实时把改动同步到代码库。

---

## 截图

### DOM 树 + Grid 网格设置（Slate Dark 主题）
![DOM 树与 Grid 网格设置](docs/screenshots/01-overview-grid-dom.png)

### 渐变构造器 `Linear / Radial / Conic + Repeat` + Grid 子项（Synthwave '84 主题）
![渐变构造器与 Synthwave '84 主题](docs/screenshots/02-gradient-synthwave.png)

### Flexbox 容器与子项参数（`flex-grow`、`flex-shrink`、`flex-basis`、`align-self`、`order`）（Pale Mint 主题）
![Pale Mint 主题下的 Flexbox 与 Flex 子项](docs/screenshots/03-flex-item-mint.png)

### 多层 `box-shadow` 阴影构造器（Light 主题）
![Light 主题下的多层阴影构造器](docs/screenshots/04-shadow-light.png)

---

## 功能特性

- **元素选取与编号标记（`#1`、`#2`、...）：** 悬停高亮显示 `W×H` 尺寸，并跟随元素的 `border-radius`。
- **可折叠的左侧「DOM 树」面板（`DOM ▸`）：**
  - 干净的 `tag #id .class` 结构，**不包含内联样式和技术性标签**；
  - 显示 **`flex`**、**`grid`** 徽标以及当前 pin 编号 **`#1`**；
  - 支持按选择器搜索/过滤；
  - 一键选中被遮挡的容器，如 `<main>`、`<section>`、`<header>`；
  - 在 DOM 树中 `Shift+点击` 或点击 `⇄` 按钮，可替换当前激活 pin 对应的元素。
- **紧凑的单行样式面板（使用 Shadow DOM，与页面样式隔离）：**
  - 圆角（`border-radius`）、`padding`、`margin`（统一值或通过 `⊞` 分别设置 4 个角/边）、`gap`；
  - 尺寸（`width`、`height`、`max-width`）、边框、整体透明度（`opacity`）；
  - 排版（`font-size`、`font-weight`、`line-height`、`text-align`），当子元素的 `font-size` 覆盖父元素时，会给出明确提示并提供快速选择子标签的按钮；
  - 自动提取页面中**实际生效**的额外 CSS 属性（`document.styleSheets` + inline）。
- **DevTools 风格的 RGBA / HSV 颜色选择器：**
  - 2D 饱和度/明度色板，`Hue` 和 `Alpha` 滑块带棋盘格背景，支持 `R / G / B / A` 输入框。
  - `rgba(...)` 的透明度**只影响颜色本身**，不会影响子元素。
- **全高垂直渐变构造器：**
  - `Linear`、`Radial`、`Conic` + **`Repeat`** 模式（`repeating-*-gradient`）；
  - 可交互渐变条，支持拖拽色标（点击渐变条可插入新色标）；
  - 角度圆盘（`deg`）和中心位置选择；
  - 8 个内置预设。
- **多层 `box-shadow` 阴影构造器：**
  - 不限层数，支持启用/禁用、复制、删除、`inset`、`X / Y / Blur / Spread`、每层独立 RGBA 颜色，以及 4 个预设（`Soft`、`Deep`、`Neon`、`Inset`）。
- **自动识别的 Flexbox 和 Grid 区块：**
  - 容器：**`Flexbox`** 和 **`Grid`**（Grid 支持通过 `▲ / ▼` 步进器调整列/行数量）；
  - 子项：**`Flex Item`**（`flex-grow`、`flex-shrink`、`flex-basis`、`align-self`、`order`）和 **`Grid Item`**（`grid-column`、`grid-row`、`justify-self`、`align-self`）。
- **4 种界面主题（`⚙` 设置面板）：** `Slate Dark`、`Synthwave '84`、`Light`、`Pale Mint`（通过 `browser.storage.local` 全局保存）。
- **3 个面板均可拖拽：** DOM 树、颜色/渐变弹窗、主检查器面板。
- **滚动位置保持：** 修改任意控件或下拉选项时不会丢失滚动位置。
- **“修改前 / 修改后”切换**、按 URL 自动保存 pin、支持导出/复制 JSON。

---

## 项目结构

```text
.
├── manifest.json             # Firefox WebExtension 清单（MV2）
├── background.js             # 工具栏图标、快捷键和 pin 数量徽标
├── content/
│   ├── styles_helper.js      # 样式 schema、选择器、Flexbox/Grid、CSS 规则扫描
│   ├── color_picker.js       # HSV/RGBA 颜色选择器 + 渐变构造器
│   ├── shadow_editor.js      # 多层 box-shadow 构造器
│   ├── dom_tree.js           # 左侧可折叠 DOM 树面板
│   └── annotator.js          # 主覆盖层、元素选取器、主题与 MCP 桥接
├── icons/icon.svg            # 扩展图标
├── demo.html                 # 交互式测试页面（Grid + Flexbox）
├── mcp_config.example.json   # @mozilla/firefox-mcp 配置示例
└── docs/screenshots/         # 界面截图
```

---

## 安装指南

### 1. 安装官方 Firefox MCP 服务器

本项目与 Mozilla 官方开源包 [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) 配合使用（许可证：`MIT OR Apache-2.0`）。

> **注意：** 本仓库不包含 `@mozilla/firefox-mcp` 的源码副本，以避免重复上游代码和依赖——请直接通过 Bun 或 npm 安装。

使用 **Bun**（推荐）：
```bash
bun install -g @mozilla/firefox-mcp
```

或使用 **npm**：
```bash
npm install -g @mozilla/firefox-mcp
```

### 2. 在你的 AI 客户端中配置 MCP 服务器

将以下配置添加到你的 MCP 配置文件中（例如 `mcp_config.json`，可参考 [mcp_config.example.json](./mcp_config.example.json)）：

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

如果 Firefox Developer Edition 安装在非默认路径，请添加 `--firefoxPath "/path/to/firefox"` 参数（Windows 示例：`"C:\\Program Files\\Firefox Developer Edition\\firefox.exe"`）。

### 3. 将扩展加载到 Firefox

**方式 A — 通过 AI 代理自动安装（Firefox MCP）：**
让代理调用 `install_extension` 工具：
```json
{
  "type": "path",
  "path": "/absolute/path/to/repo"
}
```
（Windows 示例：`"e:\\firefox-ui-annotator"`。）

**方式 B — 在 Firefox 中手动安装：**
1. 打开 `about:debugging#/runtime/this-firefox`。
2. 点击 **Load Temporary Add-on…**（加载临时附加组件）。
3. 选择仓库根目录中的 `manifest.json` 文件。

### 4. 在测试页面上验证

启动本地 HTTP 服务器（Firefox 默认限制 `file://` 页面上的 content script）：
```bash
python -m http.server 8765 --bind 127.0.0.1
```
打开 `http://127.0.0.1:8765/demo.html`，然后按 **`Alt+Shift+E`**（或点击工具栏中的扩展图标）。

---

## 快捷键

| 快捷键 | 操作 |
|---|---|
| `Alt+Shift+E` | 开启 / 关闭元素选取模式 |
| `Alt+Shift+H` | 隐藏 / 显示标记和面板（便于截取干净截图） |
| `Esc` | 退出选取模式 / 关闭颜色弹窗 |
| 在 DOM 树中 `Shift+点击` | 替换当前激活 pin 对应的元素 |

---

## 与 AI 代理的通信协议（MCP）

### 读取修改数据
扩展会将实时 JSON 快照同步到 DOM 元素 `<script type="application/json" id="__agent_ui_feedback">` 中：
```js
() => JSON.parse(document.getElementById('__agent_ui_feedback').textContent)
```

### 向扩展发送命令
通过 `evaluate_script` 发送命令，并将 JSON 字符串放在 `detail` 中（可安全绕过 Firefox Xray 隔离）：
```js
() => {
  window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', {
    detail: JSON.stringify({ action: 'setOverlay', visible: false })
  }));
}
```

支持的命令：
- `{ action: "setOverlay", visible: true | false }` — 隐藏/显示标记和面板（用于干净截图）
- `{ action: "setPicker", active: true | false }` — 开启/关闭元素选取器
- `{ action: "previewMode", mode: "original" | "modified" }` — 切换**修改前 / 修改后**视图
- `{ action: "focusPin", id: 1, openPanel: false }` — 滚动到 `#id` 对应的区块
- `{ action: "clearPins", restoreStyles: false | true }` — 在修改已落盘到代码后清空 pin 列表

---

## 许可证

- **UI Annotator / MCP Design Studio Antigravity** 扩展 — [PolyForm Noncommercial License 1.0.0](./LICENSE)（**未经作者书面许可，禁止任何商业用途**）。
- 上游 MCP 服务器 [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) — © Mozilla，许可证 `MIT OR Apache-2.0`。
