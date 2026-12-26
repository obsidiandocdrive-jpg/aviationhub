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
el('style', document.head, '', '#tools #pageBox{margin-left:0}#tools #pinBar.inline{flex-wrap:wrap;justify-content:flex-end;overflow:visible}#tools,#tools #pdfTools{min-width:0}');
el('style', document.head, '', 'aside{position:relative}@media(max-width:760px){aside{position:absolute}}#allBtn{position:absolute;top:8px;right:10px;width:38px;height:38px;padding:0;border:0;border-radius:50%;background:none;display:flex;align-items:center;justify-content:center}#allBtn:hover{background:#8ab4f833}aside:has(#tree[hidden]) #allBtn{display:none}');
})();
