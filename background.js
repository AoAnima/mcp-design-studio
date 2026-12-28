/**
 * Фоновый скрипт UI Annotator.
 * Переключает режим выделения по клику на иконку и горячим клавишам,
 * а также отображает количество активных пинов на бейдже.
 */

const api = typeof browser !== 'undefined' ? browser : chrome;

async function отправитьКомандуАктивнойВкладке(типКоманды) {
  const [вкладка] = await api.tabs.query({ active: true, currentWindow: true });
  if (!вкладка || !вкладка.id) return;
  try {
    await api.tabs.sendMessage(вкладка.id, { type: типКоманды });
  } catch (ошибка) {
    // На системных страницах (about:*, addons.mozilla.org) content-скрипт не работает
    console.debug('[UI Annotator] Не удалось отправить команду во вкладку:', ошибка?.message || ошибка);
  }
}

api.browserAction.onClicked.addListener(() => {
  отправитьКомандуАктивнойВкладке('UI_ANNOTATOR_TOGGLE_PICKER');
});

api.commands.onCommand.addListener((команда) => {
  if (команда === 'toggle-picker') {
    отправитьКомандуАктивнойВкладке('UI_ANNOTATOR_TOGGLE_PICKER');
  } else if (команда === 'toggle-overlay') {
    отправитьКомандуАктивнойВкладке('UI_ANNOTATOR_TOGGLE_OVERLAY');
  }
});

async function уведомитьСайдбарВкладке(tabId, open) {
  if (!tabId) return;
  try {
    await api.tabs.sendMessage(tabId, { type: 'UI_ANNOTATOR_SIDEBAR_STATE', open: Boolean(open) });
  } catch {
    // системная страница или нет content-скрипта
  }
}

let sidebarOpenCount = 0;

api.runtime.onConnect.addListener((port) => {
  if (!port || port.name !== 'ui-annotator-sidebar') return;
  sidebarOpenCount++;
  api.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
    if (tab && tab.id) уведомитьСайдбарВкладке(tab.id, true);
  }).catch(() => {});

  port.onDisconnect.addListener(() => {
    sidebarOpenCount = Math.max(0, sidebarOpenCount - 1);
    if (sidebarOpenCount === 0) {
      api.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab && tab.id) уведомитьСайдбарВкладке(tab.id, false);
      }).catch(() => {});
    }
  });
});

api.tabs.onActivated.addListener(({ tabId }) => {
  if (sidebarOpenCount > 0) {
    уведомитьСайдбарВкладке(tabId, true);
  }
});

api.runtime.onMessage.addListener((сообщение, отправитель) => {
  if (!сообщение || сообщение.type !== 'UI_ANNOTATOR_BADGE') return;
  const tabId = отправитель && отправитель.tab ? отправитель.tab.id : undefined;
  if (tabId === undefined) return;

  const количество = Number(сообщение.count) || 0;
  const активен = Boolean(сообщение.active);

  if (активен) {
    api.browserAction.setBadgeText({ tabId, text: количество > 0 ? String(количество) : 'ON' });
    api.browserAction.setBadgeBackgroundColor({ tabId, color: '#0284C7' });
  } else if (количество > 0) {
    api.browserAction.setBadgeText({ tabId, text: String(количество) });
    api.browserAction.setBadgeBackgroundColor({ tabId, color: '#F97316' });
  } else {
    api.browserAction.setBadgeText({ tabId, text: '' });
  }
});
