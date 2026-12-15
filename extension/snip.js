// Injected into the page by background.js, then called as snip(<screenshot>). The view is frozen as that picture:
// drag an area (a click, or Enter, takes the whole view), draw on it, type a note. Enter saves, Esc cancels.
// Everything lives in one function so injecting the file again (the next shot) redeclares nothing.
async function snip(src) {
  document.getElementById('snapnote-root')?.remove();
  const host = document.createElement('div');
  host.id = 'snapnote-root';
  host.tabIndex = -1;
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;outline:none;cursor:crosshair';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>
    .bg { position: absolute; left: 0; top: 0; width: 100vw; height: 100vh; user-select: none; pointer-events: none; }
    .sel { position: absolute; left: -9px; top: -9px; width: 0; height: 0; box-shadow: 0 0 0 100vmax rgb(0 0 0 / .45); outline: 1px solid #fff; }
    canvas { display: block; width: 100%; height: 100%; touch-action: none; }
    .bar { position: absolute; display: flex; gap: 2px; align-items: center; padding: 6px; background: #fff; border-radius: 12px;
      box-shadow: 0 8px 28px rgb(0 0 0 / .3); font: 14px/1.4 system-ui, sans-serif; color: #111114; cursor: default; }
    .bar button { all: unset; box-sizing: border-box; width: 32px; height: 32px; display: grid; place-items: center; border-radius: 8px; cursor: pointer; font-size: 17px; }
    .bar button:hover, .bar button.on { background: #f0f0f3; }
    .bar [data-color]::after { content: ''; width: 16px; height: 16px; border-radius: 50%; background: var(--c); }
    .bar [data-color].on::after { outline: 2px solid var(--c); outline-offset: 2px; }
    .note { all: unset; box-sizing: border-box; width: 300px; margin: 0 4px; padding: 6px 10px; border: 1px solid #dcdce2; border-radius: 8px; }
    .bar [data-save] { width: auto; padding: 0 12px; background: #e5484d; color: #fff; font-weight: 600; font-size: 14px; }
    .bar [data-save]:hover { background: #d93d42; }
    .txt { all: unset; position: absolute; min-width: 140px; padding: 2px 4px; font: bold 20px system-ui, sans-serif;
      background: rgb(255 255 255 / .85); border: 1px dashed currentColor; border-radius: 4px; }
  </style><img class="bg" src="${src}"><div class="sel"></div>`;
  document.documentElement.append(host);
  const bg = root.querySelector('.bg');
  const sel = root.querySelector('.sel');
  await bg.decode();
  const scale = bg.naturalWidth / innerWidth; // screenshot pixels per CSS pixel
  host.focus();

  const close = () => host.remove();
  let note, cv, g, save, undo;
  // Clicking the picture or a button keeps the typing cursor where it is (the note), and selects no page text.
  root.addEventListener('mousedown', (e) => e.target.localName !== 'input' && e.preventDefault());
  host.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  host.onkeyup = (e) => e.stopPropagation();
  host.onkeydown = (e) => {
    e.stopPropagation(); // the page's own shortcuts stay quiet while the overlay is up
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      cv ? save() : edit({ x: 0, y: 0, w: innerWidth, h: innerHeight });
    } else if (cv && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    }
  };

  // 1. Pick the area.
  const box = (r) => Object.assign(sel.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
  let from, r;
  host.onpointerdown = (e) => {
    from = [e.clientX, e.clientY];
    host.setPointerCapture(e.pointerId);
  };
  host.onpointermove = (e) => {
    if (!from) return;
    r = { x: Math.min(from[0], e.clientX), y: Math.min(from[1], e.clientY), w: Math.abs(e.clientX - from[0]), h: Math.abs(e.clientY - from[1]) };
    box(r);
  };
  host.onpointerup = () => {
    if (from) edit(r && r.w > 8 && r.h > 8 ? r : { x: 0, y: 0, w: innerWidth, h: innerHeight });
  };

  // 2. Draw on it and write the note.
  function edit(r) {
    host.onpointerdown = host.onpointermove = host.onpointerup = null;
    host.style.cursor = 'default';
    box(r);
    cv = document.createElement('canvas');
    cv.width = Math.round(r.w * scale);
    cv.height = Math.round(r.h * scale);
    g = cv.getContext('2d');
    g.drawImage(bg, r.x * scale, r.y * scale, cv.width, cv.height, 0, 0, cv.width, cv.height);
    sel.append(cv);
    cv.style.cursor = 'crosshair';

    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.innerHTML = `
      <button data-tool="pen" class="on" title="Зураас">✎</button><button data-tool="box" title="Хүрээ">▭</button>
      <button data-tool="arrow" title="Сум">↗</button><button data-tool="text" title="Бичвэр">T</button>
      <button data-color="#e5484d" class="on" style="--c:#e5484d"></button><button data-color="#f5a524" style="--c:#f5a524"></button>
      <button data-color="#2563eb" style="--c:#2563eb"></button><button data-undo title="Буцаах (Ctrl+Z)">↶</button>
      <input class="note" placeholder="Тэмдэглэл… Enter — хадгалах, Esc — болих">
      <button data-save>Хадгалах</button>`;
    root.append(bar);
    const below = r.y + r.h + 8, h = bar.offsetHeight;
    bar.style.top = (below + h < innerHeight ? below : r.y - h - 8 > 0 ? r.y - h - 8 : r.y + r.h - h - 8) + 'px';
    bar.style.left = Math.max(8, Math.min(r.x, innerWidth - bar.offsetWidth - 8)) + 'px';
    note = bar.querySelector('.note');
    note.focus();

    let tool = 'pen', color = '#e5484d';
    const history = [];
    undo = () => history.length && g.putImageData(history.pop(), 0, 0);
    bar.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.tool || b.dataset.color) {
        bar.querySelectorAll(b.dataset.tool ? '[data-tool]' : '[data-color]').forEach((x) => x.classList.toggle('on', x === b));
        tool = b.dataset.tool ?? tool;
        color = b.dataset.color ?? color;
      }
      if ('undo' in b.dataset) undo();
      if ('save' in b.dataset) save();
    };

    const lw = 4 * scale;
    const at = (e) => [e.offsetX * scale, e.offsetY * scale];
    let start, last;
    cv.onpointerdown = (e) => {
      if (tool === 'text') return text(e);
      cv.setPointerCapture(e.pointerId);
      history.push(g.getImageData(0, 0, cv.width, cv.height));
      start = last = at(e);
      Object.assign(g, { strokeStyle: color, lineWidth: lw, lineCap: 'round', lineJoin: 'round' });
    };
    cv.onpointermove = (e) => {
      if (!start) return;
      const p = at(e);
      g.beginPath();
      if (tool === 'pen') {
        g.moveTo(...last);
        g.lineTo(...p);
        last = p;
      } else {
        g.putImageData(history.at(-1), 0, 0);
        if (tool === 'box') g.rect(start[0], start[1], p[0] - start[0], p[1] - start[1]);
        else {
          const a = Math.atan2(p[1] - start[1], p[0] - start[0]), head = 5 * lw;
          g.moveTo(...start);
          g.lineTo(...p);
          g.moveTo(p[0] - head * Math.cos(a - 0.5), p[1] - head * Math.sin(a - 0.5));
          g.lineTo(...p);
          g.lineTo(p[0] - head * Math.cos(a + 0.5), p[1] - head * Math.sin(a + 0.5));
        }
      }
      g.stroke();
    };
    cv.onpointerup = () => (start = null);

    function text(e) {
      const [x, y] = at(e);
      const t = document.createElement('input');
      t.className = 'txt';
      Object.assign(t.style, { left: e.offsetX + 'px', top: e.offsetY - 16 + 'px', color });
      sel.append(t);
      t.focus();
      t.onkeydown = (k) => {
        k.stopPropagation();
        if (k.key === 'Escape') t.value = '';
        if (k.key === 'Enter' || k.key === 'Escape') t.blur();
      };
      t.onblur = () => {
        if (t.value) {
          history.push(g.getImageData(0, 0, cv.width, cv.height));
          Object.assign(g, { font: `bold ${20 * scale}px system-ui, sans-serif`, textBaseline: 'middle', lineJoin: 'round' });
          Object.assign(g, { lineWidth: 5 * scale, strokeStyle: '#fff' });
          g.strokeText(t.value, x + 5 * scale, y);
          g.fillStyle = color;
          g.fillText(t.value, x + 5 * scale, y);
        }
        t.remove();
        note.focus();
      };
    }

    save = async () => {
      const time = Date.now();
      const shot = { time, url: location.href, title: document.title, img: cv.toDataURL('image/jpeg', 0.9) };
      close();
      await chrome.storage.local.set({ ['shot:' + time]: shot, ['note:' + time]: note.value });
      chrome.runtime.sendMessage({ ask: time, auto: true });
    };
  }
}
