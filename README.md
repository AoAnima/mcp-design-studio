<div align="center">
  <img src="./icons/icon-256.png" alt="MCP Design Studio" width="112" height="112" />
  <h1>🎨 MCP Design Studio — UI-студия для вайбкодинга</h1>
  <p>
    <strong>Живой визуальный мост «браузер → код» для AI-агентов поверх официального Firefox MCP.</strong><br/>
    Тыкаешь в блок в Firefox → пишешь коммент или крутишь стили как в Figma → говоришь агенту <em>«забери правки»</em> → он сам переносит всё в код и сверяет скрины «ДО / ПОСЛЕ».
  </p>

  <p>
    <a href="https://aoanima.github.io/mcp-design-studio/">🌐 Сайт проекта (GitHub Pages)</a> ·
    <a href="https://aoanima.github.io/mcp-design-studio/demo.html">🧪 Живой тестовый стенд</a> ·
    <a href="https://github.com/AoAnima/mcp-design-studio/releases/latest">📦 Скачать .xpi</a>
  </p>

  <p>
    🌐 <strong>Русский</strong> | <a href="./README.en.md">English</a> | <a href="./README.cn.md">中文</a>
  </p>
</div>

---

## 🔥 Почему это пушка для вайбкодинга

Хватит объяснять нейросети на пальцах, *«что там не так с отступом у третьей карточки»*. Обычные UI-аннотаторы умеют только ставить булавки с текстом. **MCP Design Studio** работает в двух режимах — под любое настроение:

1. **Ленивый режим (только текст):** лень крутить ползунки? Просто кликни по блоку (или выбери нужный `<section>` / `<main>` в чистом дереве DOM) и напиши: *«сделай покомпактнее и убери эту кнопку»*. Агент получит точный селектор, разметку, координаты и твой коммент.
2. **Режим арт-директора (визуальный diff):** хочется попасть в цвет, тень, градиент или сетку с первого раза? Накрути всё прямо на живой странице — агент заберёт чистый CSS-diff (`before → after`) и перенесёт точные значения в исходники.

---

## ⚡ Сравнение с другими UI-инструментами

| Фича | **MCP Design Studio (AoAnima)** | Обычные пин-аннотаторы | Прокси-аннотаторы | DevTools / Playwright |
|---|:---:|:---:|:---:|:---:|
| Ткнуть блок и написать коммент текстом | ✅ | ✅ | ✅ | ❌ |
| Покрутить CSS на лету (тени, градиенты, Grid/Flex) | ✅ | ❌ | ❌ | Вручную без экспорта |
| Передать агенту готовый diff `before → after` | ✅ | ❌ | ❌ | ❌ |
| Работает поверх официального `@mozilla/firefox-mcp` | ✅ *(без лишних серверов)* | Нужен свой сервер | Нужен прокси | Свой сервер |
| Чистое дерево DOM для перекрытых контейнеров | ✅ | ❌ | ❌ | Через инспектор |
| Агент сам прячет UI, сверяет «ДО / ПОСЛЕ» и чистит пины | ✅ | ❌ | ❌ | ❌ |

---

## 🧠 Почему внешний браузер через MCP удобнее встроенного браузера в Google Antigravity

В Google Antigravity есть встроенный браузер, но для регулярной работы с UI/CSS связка **внешний Firefox (или Chrome) + MCP + MCP Design Studio** даёт ощутимые преимущества по фактам:

1. **Прямые вызовы без субагента (в разы быстрее и экономнее по токенам).** Встроенный браузер Antigravity работает через отдельного браузерного субагента, который на каждое действие тратит серию ходов со скриншотами и пересказом результата. Внешний `@mozilla/firefox-mcp` даёт основному агенту прямой синхронный доступ: один вызов `evaluate_script` за доли секунды считывает весь JSON правок без лишних токенов и прослоек.
2. **Точный CSS-diff вместо догадок по скриншотам.** Вместо того чтобы агент пытался «на глаз» угадать отступы, градиент или тени по картинке, он получает точный CSS-селектор, фрагмент DOM, размеры и чистый diff `before → after` прямо с живой страницы.
3. **Нативный Sidebar (`Alt + Shift + S`) и кнопка «✓ Применить».** Расширение открывается в родной боковой панели Firefox Sidebar (или Chrome Side Panel), не мешая верстке. Кнопка **«✓ Применить»** выставляет сигнал `[data-agent-apply-signal="true"]`, который агент мгновенно ловит через `wait_for` — даже не нужно каждый раз писать команду в чат.
4. **Постоянный профиль и удобная совместная работа.** Флаг `--profilePath` сохраняет расширение, тему, размер панелей и локальные сессии между запусками. Ты спокойно крутишь интерфейс в полноценном окне браузера как в Figma, а агент сразу переносит всё в исходный код.

---

## 📸 Скриншоты

### Дерево DOM + сетка Grid со степпером `▲ / ▼` (`Slate Dark`)
![Дерево DOM и настройки сетки Grid](docs/screenshots/01-overview-grid-dom.png)

### Конструктор градиентов `Linear / Radial / Conic + Repeat` + `Элемент в Grid` (`Synthwave '84`)
![Конструктор градиентов и тема Synthwave '84](docs/screenshots/02-gradient-synthwave.png)

### Flexbox и параметры дочернего элемента (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`) (`Бледно-мятная`)
![Flexbox и Flex-item в бледно-мятной теме](docs/screenshots/03-flex-item-mint.png)

### Многослойный конструктор теней `box-shadow` (`Светлая`)
![Многослойный конструктор теней в светлой теме](docs/screenshots/04-shadow-light.png)

---

## 🧩 Что внутри коробки

- **Чистое дерево DOM (`DOM ▸`):** сворачивается в левый верхний угол, без спама из `style="..."` и служебных тегов, с бейджами `flex` / `grid` / `#1`, поиском и кликом по перекрытым контейнерам (`<main>`, `<section>`, `<header>`).
- **HSV / RGBA Color Picker в стиле DevTools:** 2D-квадрат, `Hue`, `Alpha` на шахматном фоне и поля `R / G / B / A` — прозрачность фона не делает прозрачным текст внутри.
- **Конструктор градиентов на всю высоту панели:** `Linear`, `Radial`, `Conic` + `Repeat`, перетаскиваемые стопы, кружок угла (`deg`), выбор центра и 8 готовых пресетов.
- **Многослойные тени (`box-shadow`):** сколько угодно слоёв, вкл/выкл, дублирование, `inset`, `X / Y / Blur / Spread`, RGBA-цвет на слой и пресеты (`Мягкая`, `Глубокая`, `Неон`, `Вдавленная`).
- **Умный Flexbox и Grid:** отдельные контекстные секции и для контейнеров (степпер `▲ / ▼` колонок/строк, `gap`, выравнивание), и для дочерних элементов (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`, `grid-column`, `grid-row`).
- **Умная типографика:** если у вложенных тегов задан свой `font-size`, панель честно предупредит и даст быстрые кнопки выбора нужного текста.
- **4 темы оформления (`⚙`):** `Slate Dark`, `Synthwave '84`, `Светлая`, `Бледно-мятная` (сохраняются глобально).
- **Все 3 панели перетаскиваемые (draggable)** и полностью изолированы в **Shadow DOM**.

---

## 🚀 Быстрый старт за 2 минуты

### 1. Поставь официальный Firefox MCP

Никаких кастомных бэкендов — используется официальный open-source пакет Mozilla [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) (`MIT OR Apache-2.0`):

```bash
bun install -g @mozilla/firefox-mcp
# или через npm:
npm install -g @mozilla/firefox-mcp
```

### 2. Добавь сервер в конфиг своего AI-клиента

Добавь блок в `mcp_config.json` (см. [mcp_config.example.json](./mcp_config.example.json)):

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

### 3. Поставь расширение в Firefox

- **Постоянно (подписанный `.xpi`):** скачай `ui-annotator-firefox.xpi` со страницы [Releases](https://github.com/AoAnima/mcp-design-studio/releases/latest) и перетащи в окно Firefox (или **Дополнения и темы → ⚙ → Установить дополнение из файла…**).
- **Автоматически через AI-агента (Firefox MCP):**
  ```json
  { "type": "path", "path": "/абсолютный/путь/к/mcp-design-studio" }
  ```
- **Временно из исходников:** открой `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → `manifest.json`.

### 4. Попробуй прямо сейчас на тестовом стенде

Можешь открыть [живой стенд на GitHub Pages](https://aoanima.github.io/mcp-design-studio/demo.html) или поднять локально (на `file://` Firefox по умолчанию ограничивает content-скрипты):

**Bun** *(рекомендуется, без установки пакетов)*:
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

## 🎮 Как вайбкодить в потоке

1. Открой свой сайт или локальный фронтенд в Firefox и нажми **`Alt + Shift + E`**.
2. Натыкай пины на нужные блоки (или выбери контейнеры в левом **Дереве DOM**): где-то просто напиши коммент, где-то покрути стиль до идеала.
3. Напиши в чат агенту:
   > *«Забери мои правки из Firefox, перенеси в исходный код, проверь результат и очисти пины»*
4. Агент сам прочитает JSON из `<script id="__agent_ui_feedback">`, спрячет оверлей перед скриншотом, сверит «ДО / ПОСЛЕ» и очистит пины.

### Шпаргалка по клавишам

| Сочетание | Действие |
|---|---|
| `Alt + Shift + E` | Включить / выключить режим выбора элементов |
| `Alt + Shift + S` | Открыть / закрыть панель в нативном сайдбаре Firefox |
| `Alt + Shift + H` | Быстро спрятать / показать все панели и маркеры |
| `Shift + клик` в дереве DOM | Перевесить текущий активный пин на другой контейнер |
| `Esc` | Выйти из режима выделения / закрыть окно цвета |

---

## 🤖 Готовое правило для AI-агента (Antigravity / Cursor / Claude)

Скопируй этот блок в правила проекта (`.agents`, `AGENTS.md`, `CLAUDE.md` или `.cursorrules`), чтобы агент сразу знал протокол:

```markdown
## UI Feedback via Firefox MCP (MCP Дизайн студия АО)
When the user asks to read/apply UI feedback from Firefox or runs a visual design session:
1. If waiting for the user's "✓ Применить" click in Firefox, call `wait_for` on `[data-agent-apply-signal="true"]` (timeout up to 30000 ms) or check `applyRequested` in `#__agent_ui_feedback`.
2. Call `evaluate_script` to read:
   `() => JSON.parse(document.getElementById('__agent_ui_feedback')?.textContent || 'null')`
   and acknowledge the signal with:
   `() => window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', { detail: JSON.stringify({ action: 'ackApply' }) }))`
3. Inspect each pin's `selector`, `comment`, `styleChanges` (`from -> to`), and `element.htmlSnippet`.
4. If visual verification is needed, hide overlays via:
   `() => window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', { detail: JSON.stringify({ action: 'setOverlay', visible: false }) }))`
   and take `screenshot_page` (optionally toggle `{ action: 'previewMode', mode: 'original' | 'modified' }`).
5. Apply changes to the real source files (HTML/CSS/components), reload/verify, and clear accepted pins with:
   `() => window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', { detail: JSON.stringify({ action: 'clearPins', restoreStyles: false }) }))`
```

---

## ⚠️ Лицензия

- Расширение **MCP Design Studio (UI Annotator)** распространяется под некоммерческой лицензией **[PolyForm Noncommercial License 1.0.0](./LICENSE)** — идеально для пет-проектов, обучения, исследований и open-source, но **коммерческое использование запрещено** без письменного разрешения автора (`AoAnima`).
- Сторонний MCP-сервер [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) — автор Mozilla, свободные лицензии `MIT OR Apache-2.0`.
