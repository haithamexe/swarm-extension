// Toolbar icon = start/stop. Right-click menu on the icon = every control the
// original put in its on-page dock. The badge on the icon shows the state.

const DEFAULTS = { speed: 1, tour: false };

async function settings() {
  return { ...DEFAULTS, ...(await chrome.storage.local.get(DEFAULTS)) };
}

async function buildMenus() {
  const s = await settings();
  await chrome.contextMenus.removeAll();
  const add = (o) => chrome.contextMenus.create({ contexts: ['action'], ...o });
  add({ id: 'speed', title: 'Speed' });
  for (const n of [1, 2, 3]) {
    add({ id: 'speed-' + n, parentId: 'speed', type: 'radio', title: n + '×   (key ' + n + ')', checked: s.speed === n });
  }
  add({ id: 'tour', type: 'checkbox', title: 'Tour: auto-scroll   (key T)', checked: !!s.tour });
  add({ id: 'replay', title: 'Replay   (key R)' });
  add({ id: 'golive', title: 'Go live   (key G)' });
  add({ id: 'stop', title: 'Stop   (Esc)' });
}

chrome.runtime.onInstalled.addListener(buildMenus);
chrome.runtime.onStartup.addListener(buildMenus);

// Keep the menu ticks in step when the page changes a setting by key.
chrome.storage.onChanged.addListener((ch) => {
  if (ch.tour) chrome.contextMenus.update('tour', { checked: !!ch.tour.newValue }).catch(() => {});
  if (ch.speed) chrome.contextMenus.update('speed-' + ch.speed.newValue, { checked: true }).catch(() => {});
});

async function send(tabId, cmd) {
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      func: (c) => {
        if (window.__swarmExtension) { window.__swarmExtension.command(c); return true; }
        return false;
      },
      args: [cmd],
    });
    if (!res?.result && (cmd === 'toggle' || cmd === 'replay')) {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['swarm.js'] });
    }
  } catch (e) {
    // chrome:// pages, the Web Store and similar refuse scripts.
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#888' });
    chrome.action.setBadgeText({ tabId, text: '×' });
    setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {}), 1500);
  }
}

chrome.action.onClicked.addListener((tab) => send(tab.id, 'toggle'));

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const id = String(info.menuItemId);
  if (id.startsWith('speed-')) return chrome.storage.local.set({ speed: Number(id.slice(6)) });
  if (id === 'tour') return chrome.storage.local.set({ tour: !!info.checked });
  if (tab?.id != null) send(tab.id, id);
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'badge' || !sender.tab) return;
  const tabId = sender.tab.id;
  chrome.action.setBadgeBackgroundColor({ tabId, color: msg.color || '#0d99ff' });
  chrome.action.setBadgeText({ tabId, text: msg.text || '' });
});
