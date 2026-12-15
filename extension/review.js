// Every shot with your note and Claude's, oldest first. Both notes stay editable here; «HTML татах» saves one
// file with the pictures inside, to send after the meeting. Claude's notes appear here as they arrive.
const $ = (s) => document.querySelector(s);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const when = (t) => new Date(t).toLocaleString('mn-MN', { dateStyle: 'short', timeStyle: 'short' });
const ours = (k) => /^(shot|note|ai):/.test(k);

const all = await chrome.storage.local.get(null);
const shots = Object.keys(all).filter((k) => k.startsWith('shot:')).map((k) => all[k]).sort((a, b) => a.time - b.time);
const text = (kind, t) => all[kind + ':' + t] ?? '';

const card = (s, i, editable) => `
  <figure data-time="${s.time}">
    <img src="${s.img}" alt="">
    <figcaption>
      <h2>${i + 1}. ${esc(s.title || s.url)}</h2>
      <p class="muted">${esc(s.url)} · ${when(s.time)}</p>
      <div class="note" data-kind="note" ${editable ? 'contenteditable="plaintext-only"' : ''}>${esc(text('note', s.time))}</div>
      <div class="note ai" data-kind="ai" ${editable ? 'contenteditable="plaintext-only"' : ''}>${esc(text('ai', s.time))}</div>
      ${editable ? '<button class="ghost ask">✨ Claude дахин бичих</button> <button class="ghost del">Устгах</button>' : ''}
    </figcaption>
  </figure>`;

$('#list').innerHTML = shots.length
  ? shots.map((s, i) => card(s, i, true)).join('')
  : '<p class="muted">Одоогоор зураг алга. Хуудсан дээр Alt+Shift+S дарж хэсгээ сонгоно уу.</p>';

$('#list').oninput = (e) => {
  const t = e.target.closest('figure').dataset.time;
  all[e.target.dataset.kind + ':' + t] = e.target.innerText;
  chrome.storage.local.set({ [e.target.dataset.kind + ':' + t]: e.target.innerText });
};
$('#list').onclick = async (e) => {
  const t = e.target.closest('figure')?.dataset.time;
  if (e.target.matches('.ask')) chrome.runtime.sendMessage({ ask: Number(t) });
  if (e.target.matches('.del')) {
    await chrome.storage.local.remove(['shot:', 'note:', 'ai:'].map((k) => k + t));
    location.reload();
  }
};
// Claude's notes come in while this page is open.
chrome.storage.onChanged.addListener((changes) => {
  for (const [k, { newValue }] of Object.entries(changes)) {
    const el = k.startsWith('ai:') && $(`figure[data-time="${k.slice(3)}"] .ai`);
    if (el && document.activeElement !== el) el.textContent = all[k] = newValue ?? '';
  }
});

const { 'opt:claude': claude = true } = await chrome.storage.local.get('opt:claude');
$('#claude').checked = claude;
$('#claude').onchange = (e) => chrome.storage.local.set({ 'opt:claude': e.target.checked });

$('#print').onclick = () => print();
$('#clear').onclick = async () => {
  if (!confirm(`${shots.length} зураг, тэмдэглэлийг бүгдийг устгах уу? Буцаах боломжгүй.`)) return;
  await chrome.storage.local.remove((await chrome.storage.local.getKeys()).filter(ours));
  location.reload();
};
$('#export').onclick = async () => {
  const css = await (await fetch('style.css')).text();
  const html = `<!doctype html><html lang="mn"><meta charset="utf-8"><title>${document.title}</title>
<style>${css}</style><body class="review"><header><h1>${document.title}</h1></header>
<main>${shots.map((s, i) => card(s, i, false)).join('')}</main></body></html>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  a.download = `snapnote-${new Date().toISOString().slice(0, 10)}.html`;
  a.click();
};
