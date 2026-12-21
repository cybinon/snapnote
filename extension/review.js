// Every shot with your note and Claude's, oldest first. Both notes stay editable here; «HTML татах» saves one
// file with the pictures inside, to send after the meeting. Claude's notes appear here as they arrive.
const $ = (s) => document.querySelector(s);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const when = (t) => new Date(t).toLocaleString('mn-MN', { dateStyle: 'short', timeStyle: 'short' });
const ours = (k) => /^(shot|note|ai):|^rec$/.test(k);
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

const all = await chrome.storage.local.get(null);
const shots = Object.keys(all).filter((k) => k.startsWith('shot:')).map((k) => all[k]).sort((a, b) => a.time - b.time);
const text = (kind, t) => all[kind + ':' + t] ?? '';
// A shot taken during the recording shows how far into the sound file it is.
// ponytail: only the last recording is remembered; keep a list if one meeting gets several files.
const rec = all.rec;
const heard = (t) => (rec && t >= rec.start && t <= (rec.end ?? Infinity) ? ` · 🎙 ${clock(t - rec.start)}` : '');

const card = (s, i, editable) => `
  <figure data-time="${s.time}">
    <img src="${s.img}" alt="">
    <figcaption>
      <h2>${i + 1}. ${esc(s.title || s.url)}</h2>
      <p class="muted">${esc(s.url)} · ${when(s.time)}${heard(s.time)}</p>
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
  save(new Blob([html], { type: 'text/html' }), 'html');
};
function save(blob, ext) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `snapnote-${new Date().toISOString().slice(0, 10)}.${ext}`;
  a.click();
}

// Sound: «Дуу бичих» records the chosen microphone on this page, so the page stays open for the whole meeting;
// «Зогсоох» saves one file to Downloads. Chrome shows microphone names only after it has been allowed once.
// ponytail: the sound is held in memory until Stop, so a crashed tab loses it; write pieces to disk if that bites.
async function mics() {
  const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  const chosen = $('#mic').value || localStorage.mic;
  $('#mic').innerHTML = list.map((d, i) => `<option value="${d.deviceId}">${esc(d.label || 'Микрофон ' + (i + 1))}</option>`).join('');
  if (list.some((d) => d.deviceId === chosen)) $('#mic').value = chosen;
  return list.some((d) => d.label);
}
mics();
navigator.mediaDevices.ondevicechange = mics;
$('#mic').onchange = (e) => (localStorage.mic = e.target.value);

let recorder;
onbeforeunload = (e) => recorder && e.preventDefault();
$('#rec').onclick = async () => {
  if (recorder) return recorder.stop();
  const named = await mics();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: named && $('#mic').value ? { deviceId: { exact: $('#mic').value } } : true });
  } catch (e) {
    return alert('Микрофон нээгдсэнгүй: ' + e.message);
  }
  if (!named) {
    // First time: the permission was just given, so the names are readable now. Let the user choose before recording.
    stream.getTracks().forEach((t) => t.stop());
    await mics();
    return alert('Микрофоноо сонгоод «Дуу бичих»-ийг дахин дарна уу.');
  }
  // m4a (AAC) opens in every Mac player; where Chrome cannot write it (Linux) the file is webm, which Chrome and VLC play.
  const AAC = 'audio/mp4;codecs=mp4a.40.2';
  const m4a = MediaRecorder.isTypeSupported(AAC);
  const chunks = [];
  recorder = new MediaRecorder(stream, { mimeType: m4a ? AAC : 'audio/webm', audioBitsPerSecond: 64000 }); // about 30 MB an hour
  recorder.ondataavailable = (e) => chunks.push(e.data);
  const start = Date.now();
  await chrome.storage.local.set({ rec: { start } });
  const tick = setInterval(() => ($('#rec').textContent = '■ Зогсоох ' + clock(Date.now() - start)), 1000);
  $('#rec').textContent = '■ Зогсоох 0:00';
  $('#mic').disabled = true;
  // Also runs when the microphone is unplugged, so what was recorded up to then is still saved.
  recorder.onstop = () => {
    clearInterval(tick);
    stream.getTracks().forEach((t) => t.stop());
    chrome.storage.local.set({ rec: { start, end: Date.now() } });
    save(new Blob(chunks, { type: recorder.mimeType }), m4a ? 'm4a' : 'webm');
    recorder = null;
    $('#rec').textContent = '● Дуу бичих';
    $('#mic').disabled = false;
  };
  recorder.start();
};
