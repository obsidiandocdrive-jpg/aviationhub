/* Keyboard shortcut list in the Aerodrome Inspector style. window.KEYS() gives [[group, [[keys, text]]]]. */
(() => {
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const sep = (c, t) => '<i class="' + c + '">' + t + '</i>';
  const caps = k => String(k).split(/ or |, (?=Ctrl|Alt|Shift)/).map(a => a.split(' + ').map(b => {
    let p = b.split(' / ');
    if (p.length < 2 && b.split(/\s+/).every(x => x.length === 1 || x === '…')) p = b.split(/\s+/);
    return p.map(x => x === '…' ? sep('pl', 'to') : '<kbd>' + esc(x) + '</kbd>').join('');
  }).join(sep('pl', '+'))).join(sep('pl', 'or'));
  const K = '#keyHelp', B = '1px solid #eef0f3';
  const css = [
    '{box-sizing:border-box;width:min(930px,calc(100% - 32px));height:min(80vh,620px);max-width:none;max-height:none;margin:auto;padding:0;border:0;border-radius:18px;background:#fff;color:#1d2939;overflow:hidden;font:400 13.5px/1.45 "Public Sans",system-ui,sans-serif;text-align:left;box-shadow:0 32px 80px rgba(16,24,40,.34)}',
    '[open]{display:flex;flex-direction:column}', '::backdrop{background:rgba(16,24,40,.5);backdrop-filter:blur(3px)}',
    ' [hidden]{display:none!important}', ' header{display:flex;justify-content:space-between;gap:16px;padding:22px 26px 12px}',
    ' h3{margin:0;font-size:19px;color:#101828}', ' h4{margin:0 0 6px;font-size:14px;color:#101828}', ' p{margin:4px 0 0;font-size:13px;color:#667085}',
    ' .kx{align-self:flex-start;border:1px solid #e4e7ec;background:#f2f4f7;color:#667085;border-radius:8px;padding:6px 10px;font-size:11px;cursor:pointer}',
    ' input{margin:0 26px 14px;height:40px;flex:none;box-sizing:border-box;border:1px solid #dfe4ec;border-radius:10px;background:#f8fafc;color:#101828;padding:0 14px;font:inherit}',
    ' .kb{flex:1;min-height:0;display:flex;border-top:' + B + '}',
    ' nav{width:235px;flex:none;overflow:auto;padding:12px 16px;border-right:' + B + '}',
    ' .kn{display:flex;justify-content:space-between;gap:8px;width:100%;margin-bottom:4px;padding:11px 14px;border:1px solid transparent;border-radius:10px;background:none;color:#475467;font:600 13px/1.3 inherit;text-align:left;cursor:pointer}',
    ' .kn.cur{border-color:#dfe4ec;color:#1d4fd7;box-shadow:0 1px 4px rgba(16,24,40,.08)}', ' .kn b{font-size:11px;color:#667085}',
    ' .kp{flex:1;min-width:0;overflow:auto;padding:16px 26px}', ' .r{display:flex;justify-content:space-between;align-items:center;gap:14px;padding:9px 0;border-top:' + B + '}',
    ' .kk{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;max-width:55%}',
    ' kbd{font:600 12px ui-monospace,monospace;color:#344054;background:#fff;border:1px solid #d5dae3;border-bottom-width:2px;border-radius:5px;padding:3px 7px}',
    ' i{font-style:normal;font-size:11.5px;color:#98a2b3;align-self:center;margin:0 2px}'
  ].map(r => K + r).join('') + '@media(max-width:640px){' + K + ' .kb{flex-direction:column}' + K + ' nav{display:flex;width:auto;border-right:0;padding:8px}' + K + ' .kn{width:auto;white-space:nowrap}}';
  const box = () => document.getElementById('keyHelp');
  function show() {
    const G = window.KEYS();
    const d = document.createElement('dialog');
    d.id = 'keyHelp';
    d.innerHTML = '<style>' + css + '</style><header><div><h3>Keyboard shortcuts</h3><p>Work without the mouse. Single keys are ignored while you are typing in a field.</p></div><button type="button" class="kx">Esc</button></header>' +
      '<input type="search" placeholder="Filter shortcuts" aria-label="Filter shortcuts"><div class="kb"><nav>' +
      G.map((g, i) => '<button type="button" class="kn" data-i="' + i + '"><span>' + esc(g[0]) + '</span><b>' + g[1].length + '</b></button>').join('') + '</nav><div class="kp">' +
      G.map(g => '<section><h4>' + esc(g[0]) + '</h4>' + g[1].map(r => '<div class="r"><span>' + esc(r[1]) + '</span><span class="kk">' + caps(r[0]) + '</span></div>').join('') + '</section>').join('') +
      '<p class="kno">No shortcut matches.</p></div></div>';
    const q = d.querySelector('input'), nav = [...d.querySelectorAll('.kn')];
    let act = 0;
    const paint = () => {
      const s = q.value.trim().toLowerCase();
      let n = 0;
      d.querySelectorAll('section').forEach((g, i) => {
        let v = 0;
        g.querySelectorAll('.r').forEach(r => { r.hidden = !!s && !(G[i][0] + ' ' + r.textContent).toLowerCase().includes(s); if (!r.hidden) v++; });
        g.hidden = s ? !v : i !== act;
        nav[i].hidden = !v;
        nav[i].classList.toggle('cur', !s && i === act);
        n += v;
      });
      d.querySelector('.kno').hidden = n > 0;
    };
    q.oninput = paint;
    d.onclick = e => {
      const b = e.target.closest('.kn');
      if (b) { act = Number(b.dataset.i); q.value = ''; paint(); }
      else if (e.target === d || e.target.closest('.kx')) d.close();
    };
    d.onclose = () => d.remove();
    document.body.append(d);
    paint();
    d.showModal();
    q.focus();
  }
  // Loaded first, so the app's own shortcuts stay quiet while the list is open.
  addEventListener('keydown', e => {
    const d = box(), t = e.target;
    const typing = t.closest && t.closest('textarea, select, [contenteditable], input:not([type=range]):not([type=checkbox])');
    const ask = e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (d) {
      e.stopImmediatePropagation();
      if (e.key === 'Escape' || (ask && !typing)) { e.preventDefault(); d.close(); }
    } else if (ask && !typing && window.KEYS && !document.querySelector('dialog[open], .scrim, #cfscrim, #drawer')) {
      e.preventDefault(); e.stopImmediatePropagation(); show();
    }
  }, true);
})();
// Styled row menu and folder download dialog. Include after the other add-ons.
(() => {
document.head.appendChild(document.createElement('style')).textContent = `
#rowMenu{min-width:248px;padding:6px;gap:2px;border-radius:14px;background:var(--panel);box-shadow:0 2px 6px #0f172a14,0 14px 36px #0f172a2e}
#rowMenu button{display:flex;align-items:center;gap:12px;min-height:40px;padding:8px 12px;border-radius:9px;font-weight:500;background:none}
#rowMenu button:hover,#rowMenu button:focus-visible{background:#8ab4f833}
#rowMenu .ic{width:18px;height:18px;color:#0b57d0}
#rowMenu button.danger,#rowMenu button.danger .ic{color:#c62828}
#rowMenu hr{width:100%;margin:4px 0;border:0;border-top:1px solid var(--line)}
#rowMenu .ob{margin-left:auto!important}
#folderBox{width:min(400px,calc(100vw - 24px));padding:0;border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--ink);box-shadow:0 24px 60px #0f172a47}
#folderBox::backdrop{background:#0f172a59}
#folderBox header{display:flex;flex-wrap:nowrap;align-items:center;gap:12px;padding:14px 16px;background:none;border-bottom:1px solid var(--line);color:inherit}
#folderBox h2{margin:0;font-size:16px;overflow-wrap:anywhere}#folderBox header div{flex:1;min-width:0}
#folderBox small{display:block;font-size:12px;color:var(--mute);font-weight:400}
#folderBox button{display:flex;align-items:center;gap:14px;text-align:left;background:none}
#folderBox .x{border:0;padding:8px;border-radius:50%}
#folderBox .choice{width:calc(100% - 24px);margin:12px;padding:12px 14px;border-radius:12px;font-weight:600}
#folderBox .choice+.choice{margin-top:-4px}
#folderBox .choice:hover{border-color:#0b57d0;background:#8ab4f822}
#folderBox .choice>.ic{width:40px;height:40px;padding:10px;border-radius:11px;background:#0b57d0;color:#fff}
body:is([data-theme=dark],[data-theme=black]) #rowMenu .ic{color:#8ab4f8}`;
Object.assign(ICONS, {
  m_down: 'M12 3v11M8 10l4 4 4-4M4 16v4h16v-4', m_keep: 'M7 3h10v18l-5-4-5 4zM9 10l2 2 4-4',
  m_hide: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM4 4l16 16', m_show: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  m_ocr: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 9h8M8 12h8M8 15h5', m_bin: 'M4 7h16M10 3h4M6 7l1 14h10l1-14M10 11v6M14 11v6',
  m_app: 'M5 4h14v16H5zM9 12l2 2 4-4', m_x: 'M6 6l12 12M18 6L6 18'
});
const KINDS = [[/^download/i, 'm_down'], [/keep(ing)? offline/i, 'm_keep'], [/^exclude/i, 'm_hide'], [/^include/i, 'm_show'], [/OCR/, 'm_ocr'], [/^remove/i, 'm_bin']];
const popupBefore = openPopup;
openPopup = (x, y, items) => {
  popupBefore(x, y, items);
  popup.querySelectorAll('button').forEach(b => {
    const text = b.textContent.trim(), kind = KINDS.find(k => k[0].test(text));
    if (/^(exclude|include|remove)/i.test(text) && b.previousElementSibling) b.before(document.createElement('hr'));
    if (/^remove/i.test(text)) b.classList.add('danger');
    if (kind) icon(b, kind[1]);
  });
  // Place it again, now that it has its final size.
  popup.style.left = Math.max(8, Math.min(x, innerWidth - popup.offsetWidth - 8)) + 'px';
  popup.style.top = Math.max(8, y + popup.offsetHeight + 16 > innerHeight ? y - popup.offsetHeight - 12 : y + 12) + 'px';
};
const chain = i => i > 0 && folders[i] ? [...chain(folders[i].parent), folders[i].name] : [];
const placed = f => ({ ...f, path: chain(f.folder) });
// Every PDF, including excluded folders and files already saved.
function everything() {
  const all = new Map(files.map(f => [f.id, placed(f)]));
  device.files.forEach(f => { if (!all.has(f.id)) all.set(f.id, { id: f.id, name: f.name, size: sizeOf(f), modified: '', path: [device.name || 'Added files', ...(f.path ? f.path.split('/') : [])] }); });
  return [...all.values()];
}
function openBox(title, all, list, single) {
  const mb = Math.round(list.reduce((a, f) => a + (f.size || 0), 0) / 1048576);
  const box = el('dialog', document.body); box.id = 'folderBox'; box.setAttribute('aria-label', 'Download or save ' + title);
  box.onclose = () => box.remove();
  box.onclick = e => { if (e.target === box) box.close(); };
  const head = el('header', box), name = el('div', head);
  el('h2', name, '', title);
  el('small', name, '', list.length + ' documents, ' + mb + ' MB' + (all.length > list.length ? '. ' + (all.length - list.length) + ' over 25 MB left out' : ''));
  const x = el('button', head, 'x'); x.setAttribute('aria-label', 'Close'); icon(x, 'm_x'); x.onclick = () => box.close();
  const choice = (label, hint, pic, run) => {
    const b = el('button', box, 'choice'), t = el('span', b, '', label); el('small', t, '', hint); icon(b, pic);
    b.disabled = !list.length;
    b.onclick = () => { box.close(); folderQueue = folderQueue.then(() => run(title, list)).catch(e => say(e.message)); };
  };
  if (single) choice('Download to device', 'PDF files go to your Downloads folder', 'm_down', (t, l) => downloadFolder(t, l));
  choice('Save in this app', 'Read offline inside the app', 'm_app', (t, l) => saveFolder(t, l));
  const can = 'showDirectoryPicker' in window;
  choice('Save to a folder', can ? 'You pick the folder. Subfolders are kept' : 'Needs Chrome or Edge', 'm_keep', null);
  const toFolder = box.lastElementChild; toFolder.disabled = !can || !list.length || !window.queueToFolder;
  toFolder.onclick = () => { box.close(); queueToFolder(single ? list.map(placed) : list); };
  box.showModal();
}
folderOffline = i => { const all = inFolder(i); openBox(folders[i].name, all, all.filter(fits), true); };
const allBtn = el('button', document.querySelector('aside'));
allBtn.id = 'allBtn'; allBtn.title = 'Download all folders'; allBtn.setAttribute('aria-label', allBtn.title); icon(allBtn, 'm_down');
allBtn.onclick = () => { const list = everything(); openBox('All folders', list, list, false); };
// Download all and Remove all, in the reader's menu after Download.
const menuItem = (after, id, label, pic, fn) => {
  const b = document.createElement('button'); b.id = id; b.type = 'button'; el('span', b, '', label); icon(b, pic); b.onclick = fn; after.after(b); return b;
};
const removeAll = async () => {
  await savedReady.catch(() => {});
  const ids = Object.keys(saved);
  if (!ids.length) return say('There are no saved copies to remove.');
  if (!confirm('Remove all ' + ids.length + ' saved copies from this app? Your original files are not deleted.')) return;
  if (window.cancelSaves) cancelSaves();
  pinned.clear(); keepLocal('pinned', []);   // otherwise "Keep offline" would save them again
  for (const id of ids) await drop(id);
  badges(); say('Removed ' + ids.length + ' saved copies.');
};
const allItem = menuItem($('down'), 'downAll', 'Download all', 'm_down', () => allBtn.onclick());
menuItem(allItem, 'removeAll', 'Remove all', 'm_bin', removeAll);
el('style', document.head, '', '#menu #removeAll,#menu #removeAll .ic{color:#c62828}');
// Page box, search and arrows stay on the left. Pinned buttons wrap instead of scrolling sideways.
el('style', document.head, '', '#tools #pageBox{margin-left:0}#tools #pinBar.inline{flex:none;justify-content:flex-end;overflow:visible}#tools #findWrap{min-width:180px}#tools,#tools #pdfTools{min-width:0}');
// Bookmarks as one card per document; zoom controls stay visible on phones.
el('style', document.head, '', `
#marks>button{width:100%;min-height:40px;margin:0 0 10px;border:1px solid var(--line);border-radius:10px;box-shadow:none;font-weight:600;color:#0b57d0}
#marks>button::before{content:'+  '}
#marks .group{margin:0 0 10px;border:1px solid var(--line);border-radius:12px;background:var(--panel);overflow:hidden}
#marks .row.bmk{margin:0;border-radius:0}#marks .acts+.row.bmk{border-top:1px solid var(--line)}
#marks .row.bmk>.item{align-items:center;gap:8px;min-height:44px;padding:8px 4px 8px 12px;border-radius:0}
#marks .bmk .label{white-space:normal;overflow-wrap:anywhere}
#marks .bmk .pno{min-width:48px;padding:1px 6px;border-radius:6px;background:var(--bg);text-align:center;font-variant-numeric:tabular-nums}
#menu #offline{display:none}
@media(max-width:760px){#side{scrollbar-width:none}#side button{font-size:10px}}
@media(max-width:600px){#menu{padding-bottom:0}
#menu #nav{position:sticky;bottom:0;z-index:2;flex:none;background:var(--panel);padding-bottom:calc(8px + env(safe-area-inset-bottom,0px))}
#menu #float{padding-right:48px}#menu .sec.doc button{padding:9px 8px}}`);
// Ctrl +, -, 0 and Ctrl + wheel zoom the PDF only, while one is open.
const zoomPdf = dir => dir ? zoomBy(dir > 0 ? 1.25 : .8) : setView(isFlow(cur.mode) ? cur.mode : 'width');
const HUB_URL = 'https://aviationhub-one.vercel.app';
addEventListener('keydown', e => {
  const dir = { '+': 1, '=': 1, '-': -1, '_': -1, '0': 0 }[e.key];
  if (!(e.ctrlKey || e.metaKey) || e.altKey || dir === undefined || !pages.length) return;
  e.preventDefault(); zoomPdf(dir);
}, true);
let wheeled = 0;   // over the pages themselves the reader already handles the wheel
document.addEventListener('wheel', e => {
  if (!e.ctrlKey || !pages.length || $('view').contains(e.target)) return;
  e.preventDefault();
  if (Date.now() - wheeled > 150) { wheeled = Date.now(); zoomPdf(e.deltaY < 0 ? 1 : -1); }
}, { passive: false });
addEventListener('message', e => {
  if (e.origin === HUB_URL && e.source === window.top && e.data && typeof e.data.hubZoom === 'number' && pages.length) zoomPdf(e.data.hubZoom);
});
if (window.top !== window) {
  let told = null;
  const tell = () => { const open = pages.length > 0; if (open !== told) window.top.postMessage({ zoomState: told = open }, HUB_URL); };
  new MutationObserver(tell).observe($('view'), { childList: true }); tell();
}
// OCR all: in the reader's menu and beside Download all.
const ocrAll = () => {
  const list = everything().filter(f => !(kinds.get(f.id) > 1));
  if (!window.queueOcr || !list.length) return say('There are no PDFs to read yet.');
  if (confirm('Run OCR on ' + list.length + ' PDFs? Only scanned pages without text are read, in this browser. A large library can take hours, and the app must stay open.')) queueOcr(list);
};
menuItem(allItem, 'ocrAll', 'OCR all', 'm_ocr', ocrAll);
const ocrBtn = el('button', document.querySelector('aside'));
ocrBtn.id = 'ocrBtn'; ocrBtn.title = 'Run OCR on all'; ocrBtn.setAttribute('aria-label', ocrBtn.title); icon(ocrBtn, 'm_ocr'); ocrBtn.onclick = ocrAll;
el('style', document.head, '', '#ocrBtn{position:absolute;top:8px;right:52px;width:38px;height:38px;padding:0;border:0;border-radius:50%;background:none;display:flex;align-items:center;justify-content:center}#ocrBtn:hover{background:#8ab4f833}aside:has(#tree[hidden]) #ocrBtn{display:none}');
el('style', document.head, '', 'aside{position:relative}@media(max-width:760px){aside{position:absolute}}#allBtn{position:absolute;top:8px;right:10px;width:38px;height:38px;padding:0;border:0;border-radius:50%;background:none;display:flex;align-items:center;justify-content:center}#allBtn:hover{background:#8ab4f833}aside:has(#tree[hidden]) #allBtn{display:none}');
// ---- One card design for books in Bookmarks, Highlights and Comments. ----
el('style', document.head, '', `
:is(#marks,#notes) .group{margin:0 0 10px;border:1px solid var(--line);border-radius:12px;background:var(--panel);overflow:hidden}
:is(#marks,#notes) .group>.row{position:relative;margin:0;border-radius:0}
:is(#marks,#notes) .group>.row>button.dots{position:absolute;top:4px;right:4px}
:is(#marks,#notes) .gname{display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:10px 12px;color:var(--ink);font-size:13px}
:is(#marks,#notes) .gname.cur{box-shadow:inset 3px 0 #0b57d0}
:is(#marks,#notes) .gname>.bname{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;padding-right:28px}
:is(#marks,#notes) .gname>small{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:15px;font-size:11px;font-weight:400;color:var(--mute)}
:is(#marks,#notes) .gname .ob{margin:0 0 0 auto}
:is(#marks,#notes) .group>.kids:not([hidden]){margin:0;border-top:1px solid var(--line)}
#notes .group>.kids{padding:0 6px}
:is(#marks,#notes) .row>.ob{align-self:center;margin:0 6px}
.tbar.top button.named{width:auto;gap:6px;padding:0 10px;border-radius:19px;font-size:12px;white-space:nowrap}
aside:has(#marks:not([hidden]) .tbar.top,#notes:not([hidden]) .tbar.top) #heading{padding-right:166px}
`);
// ---- Download status sits in one column: the right edge, on the date line. ----
el('style', document.head, '', `
aside .row{position:relative}
aside .item>.ob{position:absolute;right:10px;bottom:9px;float:none;margin:0}
aside .item:not(:has(small))>.ob{bottom:calc(50% - 7.5px)}
aside .item:has(>.ob:not([hidden])){padding-right:34px}
aside .row:not(.bmk):has(>.item>.ob:not([hidden]))>button.dots{position:absolute;right:2px;top:2px;height:26px}
aside .row>.ob{position:absolute;right:10px;top:calc(50% - 7.5px);margin:0}
aside .row:has(>.ob:not([hidden]))>.item{padding-right:66px}
aside .row:has(>.ob:not([hidden]))>button.dots{position:absolute;right:30px;top:calc(50% - 16px)}
#tabs .name{display:flex;align-items:center;gap:8px}
#tabs .name>.ob{order:1;margin:0 0 0 auto;align-self:flex-end}
`);
})();

// Pin: keeps the middle column open. On phones it sits beside the document, not over it.
(() => {
  ICONS.m_pin = 'M9 3h6l-1 6 4 4v2H6v-2l4-4zM12 15v6';
  const pinned = () => !!pref('sbPin');
  const btn = el('button', document.querySelector('aside'));
  btn.id = 'pinSide'; btn.type = 'button'; icon(btn, 'm_pin');
  const show = () => {
    const on = pinned(), label = on ? 'Unpin this column' : 'Pin this column';
    document.body.classList.toggle('sbpin', on);
    btn.title = label; btn.setAttribute('aria-label', label); btn.setAttribute('aria-pressed', on);
  };
  // Opening a document no longer closes a pinned column. The menu button still does.
  const plain = sidebar;
  sidebar = (open, quiet) => { if (open || !quiet || !pinned()) plain(open, quiet); };
  // Selecting the open section again leaves a pinned column open.
  $('side').addEventListener('click', e => {
    const b = e.target.closest('button[data-p]');
    if (b && pinned() && b.classList.contains('on') && !document.body.classList.contains('nosb')) e.stopPropagation();
  }, true);
  btn.onclick = () => { pref('sbPin', pinned() ? '' : '1'); show(); };
  show();
  if (pinned() && !narrow.matches) sidebar(true, true);
  el('style', document.head, '', `
#pinSide{position:absolute;top:8px;right:94px;width:38px;height:38px;padding:0;border:0;border-radius:50%;background:none;display:flex;align-items:center;justify-content:center}
#pinSide:hover{background:#8ab4f833}#pinSide[aria-pressed=true],#pinSide[aria-pressed=true]:hover{background:none}#pinSide[aria-pressed=true] .ic{color:#1F3864;transform:rotate(45deg)}
aside:has(#tree[hidden]) #pinSide{display:none}
@media(max-width:760px){
body.sbpin aside{position:relative;left:0;flex:none;width:46vw;box-shadow:none;border-right:1px solid var(--line)}
body.sbpin #heading{padding-left:8px;padding-right:100px;font-size:13px;min-height:44px}
body.sbpin #pinSide{width:30px;height:30px;right:70px}body.sbpin #ocrBtn{width:30px;height:30px;right:38px}body.sbpin #allBtn{width:30px;height:30px;right:6px}}`);
})();

// Arrows scroll and turn pages; - and = zoom, 0 resets.
(() => {
  const typing = 'textarea, select, dialog, [contenteditable], #grip, input:not([type=range]):not([type=checkbox])';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest(typing) || !(cur && cur.pdf && cur.doc)) return;
    const view = $('view'), zoom = e.code !== 'Numpad0' && { '-': -1, '_': -1, '=': 1, '+': 1, '0': 0 }[e.key];
    if (typeof zoom === 'number') { if (zoom) zoomBy(zoom > 0 ? 1.25 : .8); else setView(isFlow(cur.mode) ? cur.mode : 'width'); }
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      const d = e.code === 'ArrowLeft' ? -1 : 1;
      // A page wider than the screen scrolls first, then turns at its edge.
      const room = d < 0 ? view.scrollLeft : view.scrollWidth - view.clientWidth - view.scrollLeft;
      if (!isFlow(cur.mode) && room > 4) view.scrollBy({ left: d * view.clientWidth * .4 });
      else move(cur.page + d);
    } else if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      const d = e.code === 'ArrowUp' ? -1 : 1, one = view.classList.contains('onepage'), page = pages[cur.page - 1];
      if (one && page && page.offsetHeight <= view.clientHeight) move(cur.page + d);
      else view.scrollBy({ top: d * (one ? view.clientHeight * .4 : 80) });
    } else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
  $('view').addEventListener('pointerdown', () => { const a = document.activeElement; if (a && a.matches('input, select')) a.blur(); }, true);
})();

// \ goes to the search box; Esc clears the search box and leaves it.
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (e.key === '\\' && !t.closest('textarea, select, dialog, [contenteditable], input:not([type=range]):not([type=checkbox])')) {
    e.preventDefault(); e.stopPropagation(); $('q').focus(); $('q').select();
  } else if (e.key === 'Escape' && (t.id === 'q' || t.id === 'find')) {
    e.preventDefault();
    if (t.value) { t.value = ''; t.dispatchEvent(new Event('input')); }
    t.blur();
    document.querySelectorAll('.srch').forEach(x => x.classList.remove('srch'));
  }
}, true);

// Number row 1, 2, 3... opens the icons of the left strip, top to bottom. The number pad keeps its own jobs.
addEventListener('keydown', e => {
  const m = /^Digit([1-9])$/.exec(e.code || '');
  if (!m || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.target.closest('textarea, select, dialog, [contenteditable], input:not([type=range]):not([type=checkbox])')) return;
  const icon = [...document.querySelectorAll('#side [data-p]')].filter(b => !b.hidden && getComputedStyle(b).display !== 'none')[m[1] - 1];
  if (!icon) return;
  e.preventDefault(); e.stopPropagation();
  if (!e.repeat) icon.click();
}, true);

// ? shows the key list; ? or Esc closes it.
(() => {
  const groups = [
    ['Move and zoom', [['← →', 'Previous or next page (a wide page scrolls sideways first)'], ['↑ ↓', 'Scroll the document'], ['- =', 'Zoom out or in'], ['0', 'Reset zoom'], ['Ctrl + wheel', 'Zoom the document']]],
    ['Search and help', [['\\', 'Cursor in the search box'], ['Enter', 'Next match while in Find (Shift + Enter: previous)'], ['Esc', 'Clear the search box and leave it'], ['Ctrl + A', 'Select the text of the current page'], ['?', 'Show this list']]],
    ['Left icons', [['1 … 5', 'Open the icon at that position, top to bottom']]],
    ['Highlights', [['Ctrl + Z', 'Undo last highlight change'], ['Ctrl + Y', 'Redo last highlight change']]],
    ['Pages and view', [['Page Up', 'Previous page'], ['Page Down', 'Next page'], ['Home', 'First page'], ['End', 'Last page'], ['G', 'Go to a page number'], ['B', 'Bookmark this page'], ['[  ]', 'Previous or next open document'], ['\u0060 or S', 'Show or hide the side strip and column'], ['V', 'Change view'], ['T', 'Change theme'], ['R', 'Change reflow'], ['M', 'Menu'], ['Alt + Shift + 1 … 4', 'Switch app']]],
    ['Number pad (inside the Hub)', [['0', 'Show or hide the sidebar'], ['1 … 4', 'Switch app']]]
  ];
  window.KEYS = () => groups;
})();

// Single keys for the reader.
(() => {
  const next = (list, now) => list[(list.indexOf(now) + 1) % list.length];
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('textarea, select, dialog, [contenteditable], input:not([type=range]):not([type=checkbox])') || document.querySelector('dialog[open]')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, doc = cur && cur.pdf && cur.doc;
    const toPage = n => move(Math.max(1, Math.min(doc.numPages, n)));
    let act = null;
    if (k === 's' || (e.code === 'Backquote' && !e.shiftKey)) act = () => sidebar(document.body.classList.contains('nosb'));
    else if (k === 'm') act = () => { if (!$('tools').hidden) $('more').click(); };
    else if (k === 't') act = () => {
      const list = [...document.querySelectorAll('#themes button[data-theme]')].filter(b => b.dataset.theme !== 'night');
      const b = next(list, list.find(b => b.dataset.theme === document.body.dataset.theme));
      if (b) { b.click(); say('Theme: ' + b.lastElementChild.textContent); }
    };
    else if ((k === '[' || k === ']') && tabs.length > 1) act = () => select(tabs[(tabs.indexOf(cur) + (k === ']' ? 1 : -1) + tabs.length) % tabs.length]);
    else if (doc && k === 'v') act = () => {
      const mode = next(['width', 'page', 'single', 'visible', 'actual'], cur.mode);
      setView(mode); say('View: ' + { width: 'Width', page: 'Page', single: 'Single', visible: 'Visible', actual: '1:1' }[mode]);
    };
    else if (doc && k === 'r') act = () => {
      const mode = next(['off', 'all', 'clean', 'smart'], isFlow(cur.mode) ? cur.mode : 'off');
      setView(mode === 'off' ? 'width' : mode, mode !== 'off' && isFlow(cur.mode) ? cur.scale : 1);
      say('Reflow: ' + mode[0].toUpperCase() + mode.slice(1));
    };
    else if (doc && k === 'g') act = () => { $('page').focus(); $('page').select(); };
    else if (doc && k === 'b') act = () => $('star').click();
    else if (doc && k === 'PageUp') act = () => toPage(cur.page - 1);
    else if (doc && k === 'PageDown') act = () => toPage(cur.page + 1);
    else if (doc && k === 'Home') act = () => toPage(1);
    else if (doc && k === 'End') act = () => toPage(doc.numPages);
    if (!act) return;
    e.preventDefault(); e.stopPropagation(); act();
  }, true);
  // Enter in the page box leaves it, so the keys work again.
  $('page').addEventListener('keydown', e => { if (e.key === 'Enter') setTimeout(() => $('page').blur()); });
})();
// Alt + Shift + 1 ... 4 switches app, for keyboards without a number pad.
addEventListener('keydown', e => {
  const m = /^Digit([1-4])$/.exec(e.code || '');
  if (!m || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (!e.repeat) parent !== window && parent.hubKey && parent.hubKey(Number(m[1]));
}, true);
