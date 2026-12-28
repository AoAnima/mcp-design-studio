# MCP Дизайн студия Антигравити (MCP Design Studio Antigravity)

> **Живой визуальный мост «браузер → код» для AI-агентов.** Выделяй блоки прямо на странице в Firefox, крути стили, градиенты, тени и сетки как в облегчённом DevTools, оставляй комментарии — а AI-агент сам читает чистый diff через **Firefox MCP**, делает скрины «ДО / ПОСЛЕ» и переносит правки в исходный код.

🌐 **Language / Язык:** **Русский** | [English](./README.en.md) | [中文](./README.cn.md) | [中文](./README.cn.md)

---

## Зачем это нужно

Вместо долгих текстовых объяснений вроде *«сделай вторую карточку чуть круглее, добавь мягкую тень и поправь отступ сверху»*, ты:

1. Выделяешь блок прямо в Firefox (кликом или через **Дерево DOM** слева).
2. Двигаешь компактные ползунки, настраиваешь **RGBA-цвета**, **градиенты**, **тени**, **Flexbox/Grid** и оставляешь комментарий.
3. Пишешь агенту в чат: *«забери правки из Firefox и примени»*.

Агент получает точный CSS-селектор, фрагмент разметки, координаты, комментарий и **чистый diff (`before → after`)** — без ручного копирования, без сборки и без модификации самого MCP-сервера.

---

## Скриншоты

### Дерево DOM + сетка Grid (тема Slate Dark)
![Дерево DOM и настройки сетки Grid](docs/screenshots/01-overview-grid-dom.png)

### Конструктор градиентов `Linear / Radial / Conic + Repeat` + элемент в Grid (тема Synthwave '84)
![Конструктор градиентов и тема Synthwave '84](docs/screenshots/02-gradient-synthwave.png)

### Flexbox-контейнер и параметры дочернего элемента (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`) (Бледно-мятная тема)
![Flexbox и Flex-item в бледно-мятной теме](docs/screenshots/03-flex-item-mint.png)

### Многослойный конструктор теней `box-shadow` (Светлая тема)
![Многослойный конструктор теней в светлой теме](docs/screenshots/04-shadow-light.png)

---

## Возможности

- **Выбор блоков и номерные маркеры (`#1`, `#2`, ...):** подсветка при наведении с размерами `W×H`, повторяющая `border-radius` элемента.
- **Сворачиваемая левая панель «Дерево DOM» (`DOM ▸`):**
  - чистая структура `тег #id .class` **без inline-стилей и служебных тегов**;
  - бейджи **`flex`**, **`grid`** и номера активных пинов **`#1`**;
  - поиск/фильтр по селектору;
  - выбор перекрытых контейнеров вроде `<main>`, `<section>`, `<header>` в один клик;
  - `Shift+клик` или кнопка `⇄` — замена элемента текущего пина.
- **Компактная однострочная панель стилей (Shadow DOM — не конфликтует со стилями сайта):**
  - скругление углов (`border-radius`), `padding`, `margin` (общие или по 4 углам/сторонам `⊞`), `gap`;
  - размеры (`width`, `height`, `max-width`), рамка, прозрачность всего блока (`opacity`);
  - типографика (`font-size`, `font-weight`, `line-height`, `text-align`) с честной подсказкой и быстрыми кнопками выбора вложенных тегов, если их `font-size` перебивает родительский;
  - автоматическое извлечение дополнительных CSS-свойств, **реально заданных на странице** (`document.styleSheets` + inline).
- **RGBA / HSV Color Picker в стиле DevTools:**
  - 2D поле насыщенности/яркости, ползунки `Hue` и `Alpha` на шахматном фоне, поля `R / G / B / A`.
  - Прозрачность `rgba(...)` задаёт альфу **только самому цвету**, не затрагивая дочерние элементы.
- **Вертикальный конструктор градиентов (на всю высоту основной панели):**
  - `Linear`, `Radial`, `Conic` + режим **`Repeat`** (`repeating-*-gradient`);
  - интерактивная полоса с перетаскиваемыми стопами (клик по полосе добавляет новый стоп);
  - кружок угла (`deg`) и выбор позиции центра;
  - 8 готовых пресетов.
- **Многослойный конструктор теней (`box-shadow`):**
  - неограниченное число слоёв, вкл/выкл, дублирование, удаление, `inset`, `X / Y / Blur / Spread`, RGBA-цвет на каждый слой и 4 пресета (`Мягкая`, `Глубокая`, `Неон`, `Вдавленная`).
- **Автоматические секции Flexbox и Grid:**
  - для контейнеров: **`Сетка (Flexbox)`** и **`Сетка (Grid)`** (со степпером `▲ / ▼` для количества колонок и строк);
  - для дочерних элементов: **`Элемент во Flex`** (`flex-grow`, `flex-shrink`, `flex-basis`, `align-self`, `order`) и **`Элемент в Grid`** (`grid-column`, `grid-row`, `justify-self`, `align-self`).
- **4 темы оформления (панель настроек `⚙`):** `Slate Dark`, `Synthwave '84`, `Светлая`, `Бледно-мятная` (сохраняются глобально в `browser.storage.local`).
- **Все 3 панели перетаскиваемые (draggable):** дерево DOM, конструктор цвета/градиента и основная панель инструментов.
- **Сохранение скролла** при изменении любых контролов и выпадающих списков.
- **Переключение «ДО / ПОСЛЕ»**, автосохранение пинов по URL, экспорт/копирование JSON.

---

## Состав проекта

```text
.
├── manifest.json             # Манифест Firefox WebExtension (MV2)
├── background.js             # Иконка, горячие клавиши и badge
├── content/
│   ├── styles_helper.js      # Схемы стилей, селекторы, Flexbox/Grid, парсер CSS-правил
│   ├── color_picker.js       # HSV/RGBA Color Picker + конструктор градиентов
│   ├── shadow_editor.js      # Многослойный конструктор box-shadow
│   ├── dom_tree.js           # Левое сворачиваемое дерево DOM
│   └── annotator.js          # Основная панель, пикер, темы и мост для MCP
├── icons/icon.svg            # Иконка расширения
├── demo.html                 # Интерактивный тестовый стенд (Grid + Flexbox)
├── mcp_config.example.json   # Пример конфига для @mozilla/firefox-mcp
└── docs/screenshots/         # Скриншоты интерфейса
```

---

## Установка (пошагово)

### 1. Установи официальный Firefox MCP сервер

Мы используем официальный open-source пакет Mozilla [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) (лицензия `MIT OR Apache-2.0`).

> **Важно:** сам пакет `@mozilla/firefox-mcp` не копируется внутрь этого репозитория, чтобы не дублировать сторонний код и зависимости — он ставится напрямую из npm/bun одной командой.

С **Bun** (рекомендуется):
```bash
bun install -g @mozilla/firefox-mcp
```

Или с **npm**:
```bash
npm install -g @mozilla/firefox-mcp
```

### 2. Подключи MCP-сервер в своём AI-клиенте

Добавь в конфигурацию MCP (например, `mcp_config.json`, см. [mcp_config.example.json](./mcp_config.example.json)):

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

Если установлен Firefox Developer Edition в нестандартном пути, добавь флаг `--firefoxPath "C:\\Program Files\\Firefox Developer Edition\\firefox.exe"` (Windows) или соответствующий путь в macOS/Linux.

### 3. Установи расширение в Firefox

**Способ А — постоянная установка подписанного `.xpi` (рекомендуется):**
1. Скачай **`ui-annotator-firefox.xpi`** со страницы [Releases](https://github.com/AoAnima/MCP-Design-Studio-Antigravity/releases/latest) (подписан Mozilla AMO, `channel=unlisted`).
2. Перетащи файл в окно Firefox или открой его через **Дополнения и темы → ⚙ → Установить дополнение из файла…**

**Способ Б — автоматически через AI-агента (Firefox MCP):**
Попроси агента вызвать инструмент `install_extension`:
```json
{
  "type": "path",
  "path": "/абсолютный/путь/к/папке/репозитория"
}
```
(На Windows: `"e:\\firefox-ui-annotator"`.)

**Способ В — временно из исходников в обычном Firefox:**
1. Открой `about:debugging#/runtime/this-firefox`.
2. Нажми **Load Temporary Add-on…** (Загрузить временное дополнение).
3. Выбери файл `manifest.json` из корня репозитория.

### 4. Проверь на тестовом стенде

Запусти локальный HTTP-сервер любым удобным способом (на `file://` Firefox по умолчанию ограничивает content-скрипты):

**Bun** (рекомендуется, без установки пакетов):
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

Открой `http://127.0.0.1:8765/demo.html` и нажми **`Alt+Shift+E`** (или кликни по иконке расширения в тулбаре).

---

## Горячие клавиши

| Сочетание | Действие |
|---|---|
| `Alt+Shift+E` | Включить / выключить режим выделения блока |
| `Alt+Shift+H` | Скрыть / показать метки и панели (удобно для чистых скринов) |
| `Esc` | Выйти из режима выбора / закрыть окно цвета |
| `Shift+клик` в дереве DOM | Заменить элемент текущего активного пина |

---

## Протокол взаимодействия с AI-агентом (MCP)

### Чтение правок
Расширение синхронизирует JSON в DOM-элемент `<script type="application/json" id="__agent_ui_feedback">`:
```js
() => JSON.parse(document.getElementById('__agent_ui_feedback').textContent)
```

### Команды агента к расширению
Через `evaluate_script` (JSON-строка в `detail` безопасно обходит Xray-изоляцию Firefox):
```js
() => {
  window.dispatchEvent(new CustomEvent('agent-ui-feedback:command', {
    detail: JSON.stringify({ action: 'setOverlay', visible: false })
  }));
}
```

Доступные команды:
- `{ action: "setOverlay", visible: true | false }` — скрыть/показать метки и панели (для чистых скриншотов)
- `{ action: "setPicker", active: true | false }` — включить/выключить пикер
- `{ action: "previewMode", mode: "original" | "modified" }` — переключить вид **ДО / ПОСЛЕ**
- `{ action: "focusPin", id: 1, openPanel: false }` — прокрутить к блоку `#id`
- `{ action: "clearPins", restoreStyles: false | true }` — очистить список после переноса правок в код

---

## Лицензия

- Расширение **UI Annotator / MCP Design Studio Antigravity** — [PolyForm Noncommercial License 1.0.0](./LICENSE) (**коммерческое использование запрещено** без письменного разрешения автора).
- Сторонний MCP-сервер [`@mozilla/firefox-mcp`](https://github.com/mozilla/firefox-mcp) — автор Mozilla, лицензия `MIT OR Apache-2.0`.
