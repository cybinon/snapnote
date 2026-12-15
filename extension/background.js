// Alt+Shift+S or the icon: take the visible tab, then snip.js (in the page) lets you pick an area and draw on it.
// Each saved shot is sent to Claude through the native host in ../host (your own Claude login), which writes a
// short explanation into `ai:<time>`. Without the host installed, the review page says so on each shot.
const HOST = 'mn.snapnote.claude';

chrome.runtime.onInstalled.addListener(() =>
  chrome.contextMenus.create({ id: 'review', title: 'Бүгдийг харах', contexts: ['action'] }),
);
chrome.contextMenus.onClicked.addListener(review);
chrome.commands.onCommand.addListener((c) => c === 'review' && review());

// Alt+Shift+V or the menu: brings the review page forward if it is open somewhere, else opens it.
async function review() {
  const [open] = await chrome.runtime.getContexts({ contextTypes: ['TAB'], documentUrls: [chrome.runtime.getURL('review.html')] });
  if (!open) return chrome.tabs.create({ url: 'review.html' });
  await chrome.tabs.update(open.tabId, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
}

chrome.action.onClicked.addListener(start);
async function start(tab) {
  try {
    // An overlay still open (shortcut pressed twice) must be gone from the screen before the capture.
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => new Promise((done) => {
        const old = document.getElementById('snapnote-root');
        if (!old) return done();
        old.remove();
        requestAnimationFrame(() => requestAnimationFrame(done));
      }),
    });
    // Chrome allows two captures a second; a quick double press waits once and tries again.
    const capture = () => chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 95 });
    const img = await capture().catch(() => new Promise((r) => setTimeout(r, 1000)).then(capture));
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['snip.js'] });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (img) => snip(img), args: [img] });
  } catch (e) {
    chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
    chrome.action.setTitle({ tabId: tab.id, title: 'Энэ хуудсанд ажиллахгүй: ' + e.message });
  }
}

chrome.runtime.onMessage.addListener((m) => {
  if (m.ask) ask(m.ask, m.auto);
});

async function ask(time, auto) {
  const got = await chrome.storage.local.get(['shot:' + time, 'note:' + time, 'opt:claude']);
  const shot = got['shot:' + time];
  if (!shot || (auto && got['opt:claude'] === false)) return;
  await chrome.storage.local.set({ ['ai:' + time]: '…' });
  let text;
  try {
    const r = await chrome.runtime.sendNativeMessage(HOST, { img: shot.img, note: got['note:' + time] ?? '', title: shot.title, url: shot.url });
    text = r.text || '⚠ ' + r.error;
  } catch (e) {
    text = '⚠ Claude холбогдоогүй (host/install.sh): ' + e.message;
  }
  await chrome.storage.local.set({ ['ai:' + time]: text });
}

// The number of shots on the icon: the quiet sign that a save worked.
async function count() {
  const n = (await chrome.storage.local.getKeys()).filter((k) => k.startsWith('shot:')).length;
  chrome.action.setBadgeText({ text: n ? String(n) : '' });
}
chrome.storage.onChanged.addListener((changes) => Object.keys(changes).some((k) => k.startsWith('shot:')) && count());
chrome.runtime.onStartup.addListener(count);
chrome.action.setBadgeBackgroundColor({ color: '#111114' });
