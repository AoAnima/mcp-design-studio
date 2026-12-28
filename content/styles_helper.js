/**
 * Вспомогательные функции для работы со стилями, цветами, селекторами
 * и анализа реально заданных на странице CSS-правил.
 */

(function () {
  if (window.__UIAnnotatorStylesHelper) return;

  /** Группы MVP-свойств для панели быстрого редактирования. */
  const ГРУППЫ_СТИЛЕЙ = [
    {
      id: 'spacing-radius',
      title: 'Отступы и углы',
      collapsed: false,
      controls: [
        {
          prop: 'border-radius',
          label: 'Скругление',
          type: 'sides',
          min: 0,
          max: 80,
          step: 1,
          unit: 'px',
          subProps: [
            { prop: 'border-top-left-radius', label: '↖' },
            { prop: 'border-top-right-radius', label: '↗' },
            { prop: 'border-bottom-right-radius', label: '↘' },
            { prop: 'border-bottom-left-radius', label: '↙' },
          ],
        },
        {
          prop: 'padding',
          label: 'Padding',
          type: 'sides',
          min: 0,
          max: 120,
          step: 1,
          unit: 'px',
          subProps: [
            { prop: 'padding-top', label: '↑' },
            { prop: 'padding-right', label: '→' },
            { prop: 'padding-bottom', label: '↓' },
            { prop: 'padding-left', label: '←' },
          ],
        },
        {
          prop: 'margin',
          label: 'Margin',
          type: 'sides',
          min: -64,
          max: 120,
          step: 1,
          unit: 'px',
          subProps: [
            { prop: 'margin-top', label: '↑' },
            { prop: 'margin-right', label: '→' },
            { prop: 'margin-bottom', label: '↓' },
            { prop: 'margin-left', label: '←' },
          ],
        },
        {
          prop: 'gap',
          label: 'Gap',
          type: 'length',
          min: 0,
          max: 80,
          step: 1,
          unit: 'px',
        },
      ],
    },
    {
      id: 'size',
      title: 'Размеры',
      collapsed: false,
      controls: [
        { prop: 'width', label: 'Ширина', type: 'length', min: 0, max: 1400, step: 1, unit: 'px' },
        { prop: 'height', label: 'Высота', type: 'length', min: 0, max: 1000, step: 1, unit: 'px' },
        { prop: 'max-width', label: 'Макс. ширина', type: 'length', min: 0, max: 1600, step: 1, unit: 'px' },
      ],
    },
    {
      id: 'appearance',
      title: 'Цвета и рамка',
      collapsed: false,
      controls: [
        { prop: 'background-color', label: 'Фон', type: 'color' },
        { prop: 'color', label: 'Текст', type: 'color' },
        { prop: 'border-width', label: 'Толщина рамки', type: 'length', min: 0, max: 16, step: 1, unit: 'px' },
        {
          prop: 'border-style',
          label: 'Стиль рамки',
          type: 'select',
          options: ['none', 'solid', 'dashed', 'dotted'],
        },
        { prop: 'border-color', label: 'Цвет рамки', type: 'color' },
        { prop: 'opacity', label: 'Прозрачн. блока', type: 'number', min: 0, max: 1, step: 0.05 },
      ],
    },
    {
      id: 'typography',
      title: 'Типографика',
      collapsed: true,
      controls: [
        { prop: 'font-size', label: 'Размер шрифта', type: 'length', min: 8, max: 72, step: 1, unit: 'px' },
        {
          prop: 'font-weight',
          label: 'Жирность',
          type: 'select',
          options: ['300', '400', '500', '600', '700', '800'],
        },
        { prop: 'line-height', label: 'Высота строки', type: 'length', min: 0, max: 100, step: 1, unit: 'px' },
        {
          prop: 'text-align',
          label: 'Выравнивание',
          type: 'select',
          options: ['left', 'center', 'right', 'justify'],
        },
      ],
    },
  ];

  /** Контролы Flexbox (показываются автоматически при display: flex / inline-flex). */
  const КОНТРОЛЫ_FLEX = [
    {
      prop: 'flex-direction',
      label: 'Направление (direction)',
      type: 'select',
      options: ['row', 'row-reverse', 'column', 'column-reverse'],
    },
    {
      prop: 'flex-wrap',
      label: 'Перенос (wrap)',
      type: 'select',
      options: ['nowrap', 'wrap', 'wrap-reverse'],
    },
    {
      prop: 'justify-content',
      label: 'По главной оси (justify)',
      type: 'select',
      options: ['normal', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'],
    },
    {
      prop: 'align-items',
      label: 'Поперёк (align-items)',
      type: 'select',
      options: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'],
    },
    {
      prop: 'align-content',
      label: 'Строки (align-content)',
      type: 'select',
      options: ['normal', 'stretch', 'flex-start', 'center', 'flex-end', 'space-between', 'space-around'],
    },
    { prop: 'row-gap', label: 'Row gap', type: 'length', min: 0, max: 80, step: 1, unit: 'px' },
    { prop: 'column-gap', label: 'Column gap', type: 'length', min: 0, max: 80, step: 1, unit: 'px' },
  ];

  /** Контролы Grid (показываются автоматически при display: grid / inline-grid). */
  const КОНТРОЛЫ_GRID = [
    {
      prop: 'grid-template-columns',
      label: 'Колонки (template-columns)',
      type: 'grid-template',
      countLabel: 'Колонок',
      trackUnit: '1fr',
    },
    {
      prop: 'grid-template-rows',
      label: 'Строки (template-rows)',
      type: 'grid-template',
      countLabel: 'Строк',
      trackUnit: 'auto',
    },
    {
      prop: 'justify-items',
      label: 'Внутри ячейки X (justify-items)',
      type: 'select',
      options: ['normal', 'stretch', 'start', 'center', 'end'],
    },
    {
      prop: 'align-items',
      label: 'Внутри ячейки Y (align-items)',
      type: 'select',
      options: ['stretch', 'start', 'center', 'end', 'baseline'],
    },
    {
      prop: 'justify-content',
      label: 'Сетка по X (justify-content)',
      type: 'select',
      options: ['normal', 'start', 'center', 'end', 'stretch', 'space-between', 'space-around', 'space-evenly'],
    },
    {
      prop: 'align-content',
      label: 'Сетка по Y (align-content)',
      type: 'select',
      options: ['normal', 'start', 'center', 'end', 'stretch', 'space-between', 'space-around'],
    },
    {
      prop: 'grid-auto-flow',
      label: 'Автопоток (auto-flow)',
      type: 'select',
      options: ['row', 'column', 'dense', 'row dense', 'column dense'],
    },
    { prop: 'row-gap', label: 'Row gap', type: 'length', min: 0, max: 80, step: 1, unit: 'px' },
    { prop: 'column-gap', label: 'Column gap', type: 'length', min: 0, max: 80, step: 1, unit: 'px' },
  ];

  /** Контролы дочернего элемента Flexbox (показываются, когда у родителя display: flex / inline-flex). */
  const КОНТРОЛЫ_FLEX_ITEM = [
    { prop: 'flex-grow', label: 'Рост (flex-grow)', type: 'number', min: 0, max: 10, step: 1 },
    { prop: 'flex-shrink', label: 'Сжатие (flex-shrink)', type: 'number', min: 0, max: 10, step: 1 },
    { prop: 'flex-basis', label: 'База (flex-basis)', type: 'text' },
    {
      prop: 'align-self',
      label: 'Выровнять (align-self)',
      type: 'select',
      options: ['auto', 'stretch', 'flex-start', 'center', 'flex-end', 'baseline'],
    },
    { prop: 'order', label: 'Порядок (order)', type: 'number', min: -10, max: 10, step: 1 },
  ];

  /** Контролы дочернего элемента Grid (показываются, когда у родителя display: grid / inline-grid). */
  const КОНТРОЛЫ_GRID_ITEM = [
    { prop: 'grid-column', label: 'Колонка (grid-column)', type: 'text' },
    { prop: 'grid-row', label: 'Строка (grid-row)', type: 'text' },
    {
      prop: 'justify-self',
      label: 'По X (justify-self)',
      type: 'select',
      options: ['auto', 'stretch', 'start', 'center', 'end'],
    },
    {
      prop: 'align-self',
      label: 'По Y (align-self)',
      type: 'select',
      options: ['auto', 'stretch', 'start', 'center', 'end', 'baseline'],
    },
  ];

  const СВОЙСТВА_В_ОСНОВНОЙ_ПАНЕЛИ = new Set(['box-shadow']);
  for (const группа of ГРУППЫ_СТИЛЕЙ) {
    for (const контрол of группа.controls) {
      СВОЙСТВА_В_ОСНОВНОЙ_ПАНЕЛИ.add(контрол.prop);
      if (контрол.subProps) {
        for (const под of контрол.subProps) {
          СВОЙСТВА_В_ОСНОВНОЙ_ПАНЕЛИ.add(под.prop);
        }
      }
    }
  }
  for (const контрол of [...КОНТРОЛЫ_FLEX, ...КОНТРОЛЫ_GRID, ...КОНТРОЛЫ_FLEX_ITEM, ...КОНТРОЛЫ_GRID_ITEM]) {
    СВОЙСТВА_В_ОСНОВНОЙ_ПАНЕЛИ.add(контрол.prop);
  }

  /** Преобразует CSS-цвет rgb()/rgba()/#hex в hex (#rrggbb) для input[type=color]. */
  function цветВHex(значение) {
    if (!значение || typeof значение !== 'string') return '#000000';
    const чистое = значение.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(чистое)) return чистое;
    if (/^#[0-9a-f]{3}$/.test(чистое)) {
      return '#' + чистое[1] + чистое[1] + чистое[2] + чистое[2] + чистое[3] + чистое[3];
    }
    const совпадение = чистое.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
    if (!совпадение) return '#000000';
    const вДваСимвола = (число) => {
      const ограниченное = Math.max(0, Math.min(255, Math.round(Number(число) || 0)));
      return ограниченное.toString(16).padStart(2, '0');
    };
    return '#' + вДваСимвола(совпадение[1]) + вДваСимвола(совпадение[2]) + вДваСимвола(совпадение[3]);
  }

  /** Разбирает CSS-значение с числом и единицей измерения (например, "12.5px"). */
  function разобратьЧислоИЕдиницу(значение, единицаПоУмолчанию = 'px') {
    if (!значение || typeof значение !== 'string') {
      return { num: 0, unit: единицаПоУмолчанию, raw: '' };
    }
    const чистое = значение.trim();
    const совпадение = чистое.match(/^(-?\d+(?:\.\d+)?)([a-z%]*)$/i);
    if (!совпадение) {
      return { num: 0, unit: единицаПоУмолчанию, raw: чистое, isSpecial: true };
    }
    return {
      num: parseFloat(совпадение[1]),
      unit: совпадение[2] || единицаПоУмолчанию,
      raw: чистое,
      isSpecial: false,
    };
  }

  /** Экранирование идентификатора для CSS-селектора. */
  function экранироватьИдентификатор(строка) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(строка);
    }
    return String(строка).replace(/([^a-zA-Z0-9_-])/g, '\\$1');
  }

  /** Проверяет, уникален ли селектор на странице. */
  function уникаленЛиСелектор(селектор) {
    try {
      return document.querySelectorAll(селектор).length === 1;
    } catch {
      return false;
    }
  }

  /** Строит короткий и устойчивый CSS-селектор для элемента. */
  function построитьСелектор(элемент) {
    if (!элемент || элемент.nodeType !== Node.ELEMENT_NODE) return '';
    if (элемент.id) {
      const поId = `#${экранироватьИдентификатор(элемент.id)}`;
      if (уникаленЛиСелектор(поId)) return поId;
    }

    const части = [];
    let текущий = элемент;
    let глубина = 0;

    while (текущий && текущий.nodeType === Node.ELEMENT_NODE && текущий !== document.documentElement && глубина < 6) {
      let часть = текущий.tagName.toLowerCase();

      if (текущий.id) {
        часть = `#${экранироватьИдентификатор(текущий.id)}`;
        части.unshift(часть);
        const кандидат = части.join(' > ');
        if (уникаленЛиСелектор(кандидат)) return кандидат;
        break;
      }

      const классы = Array.from(текущий.classList || [])
        .filter((класс) => класс && !класс.startsWith('__agent') && класс.length < 48)
        .slice(0, 3);

      if (классы.length > 0) {
        часть += классы.map((класс) => `.${экранироватьИдентификатор(класс)}`).join('');
      }

      const родитель = текущий.parentElement;
      if (родитель) {
        const однотипные = Array.from(родитель.children).filter(
          (сосед) => сосед.tagName === текущий.tagName
        );
        if (однотипные.length > 1) {
          const индекс = однотипные.indexOf(текущий) + 1;
          часть += `:nth-of-type(${индекс})`;
        }
      }

      части.unshift(часть);
      const кандидат = части.join(' > ');
      if (уникаленЛиСелектор(кандидат)) return кандидат;

      текущий = родитель;
      глубина += 1;
    }

    return части.join(' > ') || элемент.tagName.toLowerCase();
  }

  /** Возвращает краткую подпись элемента для бейджа и списка пинов. */
  function краткаяПодписьЭлемента(элемент) {
    if (!элемент) return '';
    const тег = элемент.tagName.toLowerCase();
    const id = элемент.id ? `#${элемент.id}` : '';
    const классы = Array.from(элемент.classList || [])
      .filter((класс) => класс && !класс.startsWith('__agent'))
      .slice(0, 2)
      .map((класс) => `.${класс}`)
      .join('');
    return `${тег}${id}${классы}`;
  }

  /** Возвращает безопасный фрагмент outerHTML без огромных поддеревьев. */
  function фрагментРазметки(элемент, максДлина = 400) {
    if (!элемент) return '';
    try {
      const клон = элемент.cloneNode(false);
      let текст = (элемент.textContent || '').trim().replace(/\s+/g, ' ');
      if (текст.length > 80) текст = текст.slice(0, 80) + '…';
      if (текст) клон.textContent = текст;
      const html = клон.outerHTML;
      return html.length > максДлина ? html.slice(0, максДлина) + '…' : html;
    } catch {
      return `<${элемент.tagName.toLowerCase()}>`;
    }
  }

  /** Собирает data-атрибуты и текстовую подсказку для удобного поиска в исходниках. */
  function метаданныеЭлемента(элемент) {
    const атрибуты = {};
    for (const атрибут of Array.from(элемент.attributes || [])) {
      if (атрибут.name === 'style' || атрибут.name === 'class' || атрибут.name === 'id') continue;
      if (атрибут.name.startsWith('data-') || атрибут.name === 'role' || атрибут.name === 'name' || атрибут.name === 'type' || атрибут.name === 'href') {
        атрибуты[атрибут.name] = String(атрибут.value).slice(0, 100);
      }
    }
    const текст = (элемент.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    return {
      tag: элемент.tagName.toLowerCase(),
      id: элемент.id || null,
      classes: Array.from(элемент.classList || []),
      attributes: атрибуты,
      textPreview: текст,
      htmlSnippet: фрагментРазметки(элемент),
    };
  }

  /** Свойства-шум, которые браузер разворачивает из shorthand background / border. */
  const ШУМ_ИЗ_SHORTHAND = /^(background-(attachment|clip|origin|position(-x|-y)?|repeat|size|image)|border-(top|right|bottom|left)-(color|style|width)|border-image-(outset|repeat|slice|source|width))$/;

  const ЗНАЧЕНИЯ_ПО_УМОЛЧАНИЮ_ШУМ = new Set(['initial', 'inherit', 'unset', 'revert', 'none', 'normal', 'auto']);

  /**
   * Извлекает CSS-свойства, реально заданные на странице именно этому элементу
   * (из таблиц стилей document.styleSheets и исходного inline-стиля).
   * Основа для дальнейшего автоподтягивания любых стилей страницы.
   */
  function получитьЗаданныеСтилиЭлемента(элемент, исходныеInlineСвойства = {}) {
    const найденные = new Map();

    const добавитьИзОбъявления = (объявление, источник) => {
      if (!объявление) return;
      for (let i = 0; i < объявление.length; i += 1) {
        const имя = объявление[i];
        if (!имя) continue;
        const значение = объявление.getPropertyValue(имя).trim();
        if (!значение) continue;
        найденные.set(имя, { prop: имя, value: значение, source: источник });
      }
    };

    const обойтиПравила = (правила, источник) => {
      if (!правила) return;
      for (const правило of Array.from(правила)) {
        if (правило.type === CSSRule.STYLE_RULE && правило.selectorText) {
          let подходит = false;
          try {
            подходит = элемент.matches(правило.selectorText);
          } catch {
            подходит = false;
          }
          if (подходит) {
            добавитьИзОбъявления(правило.style, `${источник} (${правило.selectorText})`);
          }
        } else if (правило.cssRules) {
          // @media / @supports / @layer
          if (правило.conditionText && typeof window.matchMedia === 'function' && правило.type === CSSRule.MEDIA_RULE) {
            try {
              if (!window.matchMedia(правило.conditionText).matches) continue;
            } catch {
              // ignore
            }
          }
          обойтиПравила(правило.cssRules, источник);
        }
      }
    };

    for (const таблица of Array.from(document.styleSheets || [])) {
      let правила = null;
      try {
        правила = таблица.cssRules;
      } catch {
        // Кросс-доменные таблицы стилей без CORS недоступны
        continue;
      }
      const имяИсточника = таблица.href
        ? таблица.href.split('/').pop().split('?')[0] || 'stylesheet'
        : '<style>';
      обойтиПравила(правила, имяИсточника);
    }

    // Исходные inline-стили элемента (до наших правок)
    for (const [имя, значение] of Object.entries(исходныеInlineСвойства || {})) {
      if (значение) {
        найденные.set(имя, { prop: имя, value: значение, source: 'inline' });
      }
    }

    const результат = Array.from(найденные.values()).filter((запись) => {
      if (СВОЙСТВА_В_ОСНОВНОЙ_ПАНЕЛИ.has(запись.prop)) return false;
      if (ШУМ_ИЗ_SHORTHAND.test(запись.prop)) return false;
      if (запись.source !== 'inline' && ЗНАЧЕНИЯ_ПО_УМОЛЧАНИЮ_ШУМ.has(запись.value.toLowerCase())) return false;
      return true;
    });
    результат.sort((a, b) => a.prop.localeCompare(b.prop));
    return результат;
  }

  /** Считывает исходный inline style в словарь свойство -> значение. */
  function прочитатьInlineСтили(элемент) {
    const результат = {};
    if (!элемент || !элемент.style) return результат;
    for (let i = 0; i < элемент.style.length; i += 1) {
      const имя = элемент.style[i];
      результат[имя] = элемент.style.getPropertyValue(имя).trim();
    }
    return результат;
  }

  /**
   * Находит прямых/вложенных текстовых потомков, чей font-size отличается от родителя
   * (т.е. задан явно и не наследуется при изменении font-size у самого контейнера).
   */
  function найтиВложенныеПеребивающиеFontSize(элемент) {
    if (!элемент) return [];
    const parentSize = getComputedStyle(элемент).fontSize;
    const кандидаты = Array.from(элемент.querySelectorAll('h1,h2,h3,h4,h5,h6,p,span,a,button,li,label'));
    const перебивающие = [];
    for (const узел of кандидаты) {
      if (узел.id === '__agent-ui-annotator-host') continue;
      const childSize = getComputedStyle(узел).fontSize;
      if (childSize && childSize !== parentSize) {
        перебивающие.push({ element: узел, fontSize: childSize, label: краткаяПодписьЭлемента(узел) });
      }
      if (перебивающие.length >= 6) break;
    }
    return перебивающие;
  }

  window.__UIAnnotatorStylesHelper = {
    ГРУППЫ_СТИЛЕЙ,
    КОНТРОЛЫ_FLEX,
    КОНТРОЛЫ_GRID,
    КОНТРОЛЫ_FLEX_ITEM,
    КОНТРОЛЫ_GRID_ITEM,
    цветВHex,
    разобратьЧислоИЕдиницу,
    построитьСелектор,
    краткаяПодписьЭлемента,
    фрагментРазметки,
    метаданныеЭлемента,
    получитьЗаданныеСтилиЭлемента,
    прочитатьInlineСтили,
    найтиВложенныеПеребивающиеFontSize,
  };
})();
