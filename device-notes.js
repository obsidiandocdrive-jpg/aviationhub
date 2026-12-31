// Device Explorer only: highlights, comments and the faded zoom bar.
// Include after the page's main script: <script src="device-notes.js"></script>
document.head.appendChild(document.createElement('style')).textContent = `
.an{position:absolute;pointer-events:none;mix-blend-mode:multiply;border-radius:2px}
.c0{background:#fff7c2}.c1{background:#ffe45c}.c2{background:#b9ddff}.c3{background:#ffc2c2}.c4{background:#c8f2c2}.c5{background:#e2e5e9}
.an.has{border-bottom:2px solid #8a5a00}
#anPop{position:fixed;z-index:30;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 8px 24px #0003;padding:6px;display:flex;gap:6px}
#anPop>div{display:flex;flex-direction:column;gap:2px}#anPop>div+div{border-left:1px solid var(--line);padding-left:6px}
#anPop button{border:0;text-align:left;padding:8px 10px;white-space:nowrap}
#anPop .col button{color:#1b2b36}#anPop .col button[aria-pressed=true]{box-shadow:inset 0 0 0 2px #1b2b36}
#anPop .anico{display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0}#anPop .anico .ic{width:20px;height:20px}#anPop .col button{height:40px}
#anPop textarea{width:min(280px,76vw);height:100px;font:inherit;color:var(--ink);background:var(--panel)}
.antabs{display:flex;gap:6px;margin-bottom:8px}.antabs .on{background:#c2e7ff;font-weight:600}
.anitem{display:block;width:100%;text-align:left;border:0;margin:4px 0;color:#1b2b36;overflow-wrap:anywhere}
.anitem small{display:block;font-weight:600}.anitem i{display:block;background:#fff;border-radius:4px;padding:4px 6px;margin-top:4px;font-style:normal}
.anh{font-weight:600;margin:10px 4px 2px;overflow-wrap:anywhere}
#float,#float.idle,#float.idle:focus-within{opacity:.3}
@media(hover:none){#float.idle:hover{opacity:.3}}
@media(hover:hover){#float:hover,#float.idle:hover{opacity:1}}
#float:has(:focus-visible),#float.lit.lit{opacity:1}
`;
(() => {
// ORDER runs from the highest priority down.
const NAMES = ['Low', 'Medium', 'High', 'Important', 'Data', 'Reference'], ORDER = [3, 2, 1, 0, 4, 5], view = $('view');
let db = {}; try { db = JSON.parse(localStorage.getItem('notes:v1')) || {}; } catch (e) {}
let tab = 'hl', pop = null, goal = null, timer = 0, syncing = false, problem = '';
const save = () => { try { localStorage.setItem('notes:v1', JSON.stringify(db)); } catch (e) { say('This device could not save the highlight.'); } };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const infoFor = t => { const f = fileHere(t.id) || t; return { id: t.id, n: t.name, s: sizeOf(f), h: printOf(f) }; };
// Matched like bookmarks: same file, same name and size, or same contents.
const same = (a, b) => a.id === b.id || (!!a.s && a.s === b.s && plainName(a.n) === plainName(b.n)) || (!!a.h && a.h === b.h);
const records = d => Object.keys(db).filter(k => same(db[k], d));
const itemsFor = d => records(d).flatMap(k => db[k].items).filter(x => !x.del);
function change(item, edit) {
  Object.values(db).forEach(r => { if (r.items.includes(item)) r.dirty = true; });
  Object.assign(item, edit, { t: Date.now() }); save(); refresh(); soon();
}
// ---- Finding text on a page. Spaces are ignored, so page view and Reflow agree. ----
function chars(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), at = []; let text = '', n;
  while ((n = w.nextNode())) for (let i = 0; i < n.length; i++) if (!/\s/.test(n.data[i])) { text += n.data[i]; at.push([n, i]); }
  return { text, at };
}
const rootOf = d => d.classList.contains('flow') ? d : d.querySelector('.textLayer');
function rangeOf(c, x) {
  let best = -1, score = -1;
  for (let i = c.text.indexOf(x.q); i >= 0; i = c.text.indexOf(x.q, i + 1)) {
    const before = c.text.slice(Math.max(0, i - x.pre.length), i); let n = 0;
    while (n < before.length && before[before.length - 1 - n] === x.pre[x.pre.length - 1 - n]) n++;
    if (n > score) { score = n; best = i; }
  }
  if (best < 0) return null;
  const r = document.createRange(), a = c.at[best], b = c.at[best + x.q.length - 1];
  r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + 1); return r;
}
function paintNotes() {
  view.querySelectorAll('.an').forEach(e => e.remove());
  if (!cur) return;
  checkContents(cur);
  const list = itemsFor(infoFor(cur)); if (!list.length) return;
  pages.forEach(d => {
    const mine = list.filter(x => x.p === d.n), root = mine.length && rootOf(d); if (!root) return;
    const c = chars(root), box = d.getBoundingClientRect(), k = box.width / d.offsetWidth || 1;
    mine.forEach(x => {
      const r = rangeOf(c, x); if (!r) return;
      let first = null;
      [...r.getClientRects()].forEach(q => {
        if (q.width < 1) return;
        const m = document.createElement('div'); m.className = 'an c' + x.c + (x.note ? ' has' : ''); m.item = x;
        Object.assign(m.style, { left: (q.left - box.left) / k - d.clientLeft + 'px', top: (q.top - box.top) / k - d.clientTop + 'px', width: q.width / k + 'px', height: q.height / k + 'px' });
        d.append(m); first = first || m;
      });
      if (goal === x.id && first) { goal = null; first.scrollIntoView({ block: 'center' }); }
    });
  });
}
// A renamed copy is recognised by its contents, checked when it is opened.
const checking = new Set();
async function checkContents(t) {
  const info = infoFor(t);
  if (!t.doc || info.h || checking.has(t.id)) return;
  if (!Object.values(db).some(r => r.h && !same(r, info) && (!info.s || r.s === info.s))) return;
  checking.add(t.id);
  try {
    const found = await fingerprint(fileHere(t.id) || { id: t.id, name: t.name });
    if (found && found.h) refresh();
  } catch (e) {} finally { checking.delete(t.id); }
}
let painting = 0;
const repaintSoon = () => { clearTimeout(painting); painting = setTimeout(paintNotes, 150); };
new MutationObserver(list => {
  if (list.some(m => [...m.addedNodes, ...m.removedNodes].some(n => !(n.classList && n.classList.contains('an'))))) repaintSoon();
}).observe(view, { childList: true, subtree: true });
new ResizeObserver(repaintSoon).observe(view);
document.addEventListener('click', e => { if (e.target.closest('[data-align]')) repaintSoon(); });
// ---- Selecting text highlights it in Low. ----
function highlightSelection() {
  const sel = getSelection();
  if (!cur || !cur.pdf || sel.isCollapsed || !sel.rangeCount) return;
  if (cur.rot) return;   // highlights are placed on upright pages only
  const range = sel.getRangeAt(0), info = infoFor(cur), added = [];
  if (!view.contains(range.commonAncestorContainer)) return;
  // A new highlight that overlaps older ones replaces them with one, keeping their comments.
  const olds = [];
  const mine = itemsFor(info);
  const span = (c, x) => { const r = rangeOf(c, x); if (!r) return null;
    const a = c.at.findIndex(([n, i]) => n === r.startContainer && i === r.startOffset); return [a, a + x.q.length - 1]; };
  pages.forEach(d => {
    const root = rootOf(d); if (!root || !range.intersectsNode(root)) return;
    const c = chars(root);
    const inside = c.at.map(([n, i]) => range.comparePoint(n, i) >= 0 && range.comparePoint(n, i + 1) <= 0);
    let from = inside.indexOf(true), to = inside.lastIndexOf(true); if (from < 0) return;
    const joined = [], rest = mine.filter(x => x.p === d.n).map(x => [x, span(c, x)]).filter(([, s]) => s);
    for (let grew = true; grew;) {
      grew = false;
      rest.forEach(([x, [a, b]]) => {
        if (joined.includes(x) || a > to || b < from) return;
        joined.push(x); from = Math.min(from, a); to = Math.max(to, b); grew = true;
      });
    }
    olds.push(...joined);
    const part = document.createRange(); part.setStart(c.at[from][0], c.at[from][1]); part.setEnd(c.at[to][0], c.at[to][1] + 1);
    added.push({ id: uid(), p: d.n, q: c.text.slice(from, to + 1), pre: c.text.slice(Math.max(0, from - 30), from),
      text: part.toString().replace(/\s+/g, ' '), c: ORDER.find(c => joined.some(x => x.c === c)) || 0,
      note: [...new Set(joined.map(x => x.note).filter(Boolean))].join('\n\n'),
      folder: (joined.find(x => x.folder) || {}).folder || '', t: Date.now() });
  });
  if (!added.length) return;
  const key = records(info)[0] || uid(), r = db[key] || (db[key] = { ...info, items: [] });
  olds.forEach(x => { Object.assign(x, { del: true, t: Date.now() }); Object.values(db).forEach(o => { if (o.items.includes(x)) o.dirty = true; }); });
  r.items.push(...added); r.dirty = true; save(); sel.removeAllRanges(); refresh(); soon();
  fingerprint(fileHere(info.id) || { id: info.id, name: info.n }).then(f => { if (f) { r.s = f.s; r.h = f.h; r.dirty = true; save(); soon(); } }, () => {});
}
let touch = false, down = false, wait = 0;
view.addEventListener('pointerdown', e => { down = true; touch = e.pointerType !== 'mouse'; });
addEventListener('pointerup', () => { if (down && !touch) setTimeout(highlightSelection, 10); down = false; });
addEventListener('pointercancel', () => down = false);
// On touch screens a long press only selects. Once an edge is dragged and then rests, it is highlighted.
let ends = null, held = false, pending = false;
// The count starts when the finger lifts, not when a drag merely pauses.
const count = () => { clearTimeout(wait); wait = setTimeout(highlightSelection, 1000); };
addEventListener('touchstart', () => { held = true; clearTimeout(wait); }, { capture: true, passive: true });
['touchend', 'touchcancel'].forEach(type => addEventListener(type, e => {
  if (e.touches.length) return;
  held = false;
  if (pending && type === 'touchend') count();
  pending = false;
}, { capture: true, passive: true }));
document.addEventListener('selectionchange', () => {
  const sel = getSelection(), old = ends;
  if (!sel.rangeCount || sel.isCollapsed) { ends = null; clearTimeout(wait); pending = false; return; }
  const r = sel.getRangeAt(0);
  ends = [[r.startContainer, r.startOffset], [r.endContainer, r.endOffset]];
  const at = (a, b) => a[0] === b[0] && a[1] === b[1];
  if (old && at(old[0], ends[0]) && at(old[1], ends[1])) return;   // nothing moved
  clearTimeout(wait);
  // A dragged edge leaves the other one where it was. A new long press moves both.
  if (touch && old && ends.some(a => old.some(b => at(a, b)))) { if (held) pending = true; else count(); }
});
// A swipe to scroll keeps the selection. The next edge drag starts the wait again.
view.addEventListener('pointercancel', () => clearTimeout(wait));
// ---- Menu on a highlight. ----
const close = () => { if (pop) pop.remove(); pop = null; };
function place(x, y) {
  pop.style.left = Math.max(8, Math.min(x, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = Math.max(8, Math.min(y + 12, innerHeight - pop.offsetHeight - 8)) + 'px';
}
function copy(text) {
  const old = () => { const a = el('textarea', document.body); a.value = text; a.select(); const ok = document.execCommand('copy'); a.remove(); say(ok ? 'Copied' : 'Could not copy.'); };
  navigator.clipboard ? navigator.clipboard.writeText(text).then(() => say('Copied'), old) : old();
}
Object.assign(ICONS, {
  'an:Bookmark text': 'M6 3h12v18l-6-4-6 4zM12 7v6M9 10h6',
  'an:Bookmark and highlight': 'M6 3h12v18l-6-4-6 4zM9 10l2 2 4-4',
  'an:Copy': 'M9 9h11v11H9zM5 15H4V4h11v1',
  'an:Delete comment': 'M4 5h16v11H9l-5 4zM9.5 8l5 5M14.5 8l-5 5', 'an:Comment': 'M4 5h16v11H9l-5 4zM12 8v5M9.5 10.5h5',
  'an:Copy and highlight': 'M5 15H4V4h11v5M9 9h11v11H9zM12 17v-2l4-4 2 2-4 4zM12 17h6',
  'an:Remove highlight': 'M9 20h11M4 15l10-10 6 6-9 9H9zM9 10l6 6'
});
// A bookmark named after the highlighted text, placed where that text is on the page.
function bookmarkText(item) {
  if (!cur || !cur.doc) return say('Wait for the document to open, then bookmark.');
  const label = item.text.trim().slice(0, 120);
  if (bm.some(x => x.id === cur.id && x.page === item.p && x.label === label)) return say('This text is already bookmarked.'), true;
  const mark = [...view.querySelectorAll('.an')].find(m => m.item === item), page = pages.find(d => d.n === item.p);
  const y = mark && page ? Math.max(0, (mark.getBoundingClientRect().top - page.getBoundingClientRect().top - 40) / page.offsetHeight) : 0;
  const b = { key: 'bm_' + uid(), id: cur.id, name: cur.name, page: item.p, top: item.p, y, x: 0, folder: '', label };
  showMarks(bm.concat({ ...b })); queue('addBookmark', b); say('Bookmark saved.');
  // True tells the menu that the bookmark exists.
  fingerprint(fileHere(b.id) || { id: b.id, name: b.name }).then(info => {
    if (info) { b.file = info; addPrint(b.key, info); refreshMarks(); }
  });
  return true;
}
function menuFor(item, x, y) {
  close(); pop = el('div', document.body); pop.id = 'anPop';
  const a = el('div', pop), b = el('div', pop, 'col');
  const act = (label, fn) => {
    const s = el('button', a, 'anico'), key = 'an:' + label;
    s.title = label; s.setAttribute('aria-label', label); icon(s, key); s.onclick = fn;
  };
  // A highlight that carries a comment is kept, so the comment is not lost.
  act('Copy', () => { copy(item.text); close(); if (!item.note) change(item, { del: true }); });
  act('Copy and highlight', () => { copy(item.text); close(); });
  act('Bookmark text', () => { const done = bookmarkText(item); close(); if (done && !item.note) change(item, { del: true }); });
  act('Bookmark and highlight', () => { bookmarkText(item); close(); });
  if (item.note) act('Delete comment', () => { if (confirm('Delete this comment? The highlight stays.')) change(item, { note: '' }); close(); });
  act('Comment', () => {
    pop.textContent = ''; const col = el('div', pop), t = el('textarea', col); t.value = item.note; t.setAttribute('aria-label', 'Comment');
    el('button', col, '', 'Save comment').onclick = () => { change(item, { note: t.value.trim() }); close(); };
    place(x, y); t.focus();
  });
  act('Remove highlight', () => { if (!item.note || confirm('This also removes the comment. Remove?')) change(item, { del: true }); close(); });
  ORDER.forEach(c => {
    const s = el('button', b, 'c' + c, NAMES[c]); s.setAttribute('aria-pressed', item.c === c);
    s.onclick = () => { change(item, { c }); close(); };
  });
  place(x, y);
}
// ---- Undo (Ctrl+Z) and redo (Ctrl+Y) for highlights, comments and bookmarks made from a highlight. ----
const past = [], future = [];
let joining = null;
const allItems = () => Object.values(db).filter(r => r.id !== FOLDERS).flatMap(r => r.items);
const snapshot = () => ({ items: new Map(allItems().map(x => { const { id, t, ...v } = x; return [id, JSON.stringify({ del: false, ...v })]; })), marks: new Set(bm.map(b => b.key)) });
// Runs one edit and remembers what it changed. Edits made by the same click count as one step.
function tracked(fn) {
  return (...args) => {
    const before = snapshot(), result = fn(...args), after = snapshot(), step = joining || { items: [], marks: [] };
    after.items.forEach((v, id) => { const old = before.items.get(id); if (v !== old) step.items.push({ id, old: old || JSON.stringify({ ...JSON.parse(v), del: true }), now: v }); });
    bm.forEach(b => { if (!before.marks.has(b.key)) step.marks.push({ ...b }); });
    if (!joining && (step.items.length || step.marks.length)) {
      past.push(step); if (past.length > 50) past.shift();
      future.length = 0; joining = step; setTimeout(() => joining = null, 0);
    }
    return result;
  };
}
highlightSelection = tracked(highlightSelection);
change = tracked(change);
changeAll = tracked(changeAll);
bookmarkText = tracked(bookmarkText);
// ---- Selected text + star: a bookmark titled with that text, and no highlight. ----
// Selecting highlights at once, so the latest selection is remembered and its highlight taken back.
let picked = null;
const selected = () => { const s = getSelection(); return s.isCollapsed || !s.rangeCount || !view.contains(s.getRangeAt(0).commonAncestorContainer) ? '' : s.toString().replace(/\s+/g, ' ').trim(); };
const highlightOnly = highlightSelection;
highlightSelection = () => {
  const text = selected(), last = past[past.length - 1];
  highlightOnly();
  const step = past[past.length - 1];
  if (text && step !== last) picked = { text, step, doc: cur.id };
};
const starry = t => t.closest('#star, #mark') || (t.closest('#pinBar button') || {}).source === $('mark');
// Capture phase: these run before the selection is lost and before the normal star action.
document.addEventListener('pointerdown', e => {
  if (starry(e.target)) { if (selected()) highlightSelection(); }
  else if (!e.target.closest('#more, #menu')) picked = null;
}, true);
document.addEventListener('click', e => {
  if (!starry(e.target) || !cur || !cur.doc) return;
  if (selected()) highlightSelection();
  const p = picked && picked.doc === cur.id ? picked : null, loose = selected();   // loose: rotated page, never highlighted
  if (!p && !loose) return;   // nothing selected: the star works as before
  e.stopImmediatePropagation(); e.preventDefault(); picked = null;
  if (!p) { bookmarkText({ p: cur.page, text: loose }); getSelection().removeAllRanges(); return; }
  const change1 = p.step.items.find(c => !JSON.parse(c.now).del), item = change1 && allItems().find(x => x.id === change1.id);
  if (!item) return;
  const full = item.text, count = bm.length;
  item.text = p.text; bookmarkText(item); item.text = full;
  const added = bm.length > count, mine = added ? past.pop() : null;
  if (past[past.length - 1] === p.step) { travel(true); future.pop(); }   // removes the highlight, restores any it replaced
  if (mine) past.push(mine);
  say(added ? 'Bookmark saved.' : 'This text is already bookmarked.');
}, true);
function travel(back) {
  const step = (back ? past : future).pop();
  if (!step) return say(back ? 'Nothing to undo.' : 'Nothing to redo.');
  close();
  (back ? [...step.items].reverse() : step.items).forEach(c => Object.values(db).forEach(r => {
    const x = r.items.find(i => i.id === c.id);
    if (x) { Object.assign(x, JSON.parse(back ? c.old : c.now), { t: Date.now() }); r.dirty = true; }
  }));
  step.marks.forEach((m, i) => {
    if (back) { step.marks[i] = bm.find(b => b.key === m.key) || m; showMarks(bm.filter(b => b.key !== m.key)); queue('deleteBookmark', m.key); }
    else { showMarks(bm.filter(b => b.key !== m.key).concat({ ...m })); queue('addBookmark', m); }
  });
  (back ? future : past).push(step);
  save(); refresh(); soon(); say(back ? 'Undone.' : 'Redone.');
}
document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (k !== 'z' && k !== 'y')) return;
  if (e.target.closest('textarea, select, dialog, [contenteditable], input:not([type=range]):not([type=checkbox])')) return;
  e.preventDefault(); travel(k === 'z');
});
view.addEventListener('click', e => {
  if (!getSelection().isCollapsed) return;
  const hit = [...view.querySelectorAll('.an')].find(m => { const r = m.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
  if (hit) menuFor(hit.item, e.clientX, e.clientY);
});
document.addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target)) close(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
// ---- Folders, move, delete and multi-select, shared by bookmarks, highlights and comments. ----
document.head.appendChild(document.createElement('style')).textContent = `
#rowMenu{min-width:232px;max-height:calc(100vh - 16px);overflow-y:auto;padding:6px;gap:2px;border-radius:14px;box-shadow:0 2px 6px #0f172a14,0 14px 36px #0f172a2e}
#rowMenu button{display:flex;flex:none;align-items:center;gap:12px;min-height:40px;padding:8px 12px;border-radius:9px;font-weight:500}
#rowMenu .ic{width:18px;height:18px;color:#0b57d0}#rowMenu button.danger,#rowMenu button.danger .ic{color:#c62828}
body:is([data-theme=dark],[data-theme=black]) #rowMenu .ic{color:#8ab4f8}
.tbar{display:flex;align-items:center;justify-content:flex-end;gap:2px;margin:0 0 6px;min-height:36px}
.tbar b{margin-right:auto;padding-left:6px;font-size:13px}
.tbar button{display:flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:none;color:#0b57d0}
.tbar button .ic{width:20px;height:20px;color:inherit}.tbar button:hover{background:#8ab4f833}
.tbar button:disabled{opacity:.35;cursor:default;background:none}.tbar button.danger{color:#c62828}
body:is([data-theme=dark],[data-theme=black]) .tbar button:not(.danger){color:#8ab4f8}
.tbar b{padding-left:10px}
.tbar.top{position:absolute;top:8px;right:10px;margin:0;gap:4px}
.tbar.top button{width:38px;height:38px}
#marks .row>button.dots,#notes .row>button.dots{display:inline-flex;flex:none;opacity:1}
aside .row.nrow{align-items:center;border-radius:8px}
aside .row.nrow>button.anitem{display:block;flex:1;min-width:0;height:auto;margin:3px 0;padding:8px 10px;border-radius:8px;text-align:left;color:#1b2b36}
aside .row.nrow>button.anitem.c0{background:#fff7c2}aside .row.nrow>button.anitem.c1{background:#ffe45c}aside .row.nrow>button.anitem.c2{background:#b9ddff}aside .row.nrow>button.anitem.c3{background:#ffc2c2}aside .row.nrow>button.anitem.c4{background:#c8f2c2}aside .row.nrow>button.anitem.c5{background:#e2e5e9}
#notes .group{margin:0 0 10px}
#pickBox{width:min(380px,calc(100vw - 24px));max-height:min(560px,calc(100vh - 24px));padding:14px;border:1px solid var(--line);border-radius:16px;background:var(--panel);color:var(--ink);box-shadow:0 24px 60px #0f172a47}
#pickBox::backdrop{background:#0f172a59}#pickBox h2{margin:0 0 10px;font-size:16px;overflow-wrap:anywhere}
#pickBox .to{display:flex;align-items:center;gap:12px;width:100%;min-height:40px;border:0;background:none;text-align:left;color:inherit;border-radius:9px}
#pickBox .to:hover,#pickBox .to[aria-current=true]{background:#8ab4f833}#pickBox .to .ic{width:18px;height:18px;flex:none}
#pickBox form{display:flex;gap:6px;margin-top:10px}#pickBox input{flex:1;min-width:0;min-height:38px;font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:0 10px}`;
Object.assign(ICONS, {
  f_move: 'M3 6h6l2 2h10v11H3zM10 14h7M14 11l3 3-3 3', f_pick: 'M4 4h16v16H4zM8 12l3 3 5-6', f_bin: 'M4 7h16M10 3h4M6 7l1 14h10l1-14M10 11v6M14 11v6',
  f_in: 'M8 19V5M4 9l4-4 4 4M16 5v14M12 15l4 4 4-4', f_new: 'M3 6h6l2 2h10v11H3zM12 11v5M9.500 13.5h5', f_edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', f_note: 'M4 5h16v11H9l-5 4zM9 10.500h6'
});
const MENU = { 'New folder': 'f_new', 'Move within book': 'f_in', 'Move folder': 'f_move', 'Move to folder': 'f_move', 'Select': 'f_pick', 'Select all inside': 'f_pick', 'New subfolder': 'f_new', 'Rename folder': 'f_edit',
  'Delete': 'f_bin', 'Delete folder': 'f_bin', 'Delete highlight': 'f_bin', 'Delete comment': 'f_note', 'Rename': 'f_edit', 'Edit comment': 'f_edit' };
const popupPlain = openPopup;
openPopup = (x, y, items) => {
  popupPlain(x, y, items);
  popup.querySelectorAll('button').forEach(b => {
    const text = b.textContent.trim(), pic = MENU[text]; if (!pic) return;
    icon(b, pic); if (text.startsWith('Delete')) b.classList.add('danger');
  });
  popup.style.left = Math.max(8, Math.min(x, innerWidth - popup.offsetWidth - 8)) + 'px';
  popup.style.top = Math.max(8, y + popup.offsetHeight + 16 > innerHeight ? y - popup.offsetHeight - 12 : y + 12) + 'px';
};
const upOf = p => p.split('/').slice(0, -1).join('/'), lastOf = p => p.split('/').pop();
const joinPath = (up, name) => up ? up + '/' + name : name;
const within = (p, top) => p === top || String(p).startsWith(top + '/');
const cleanName = s => s.trim().replace(/\//g, '-').slice(0, 60);
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true });
function dialog(title) {
  const d = el('dialog', document.body); d.id = 'pickBox'; d.setAttribute('aria-label', title);
  d.onclose = () => d.remove(); d.onclick = e => { if (e.target === d) d.close(); };
  d.addEventListener('keydown', e => e.stopPropagation());
  el('h2', d, '', title); return d;
}
function nameForm(d, value, label, done) {
  const form = el('form', d), input = el('input', form); input.value = value; input.placeholder = 'Folder name'; input.setAttribute('aria-label', 'Folder name');
  el('button', form, '', label).type = 'submit';
  form.onsubmit = e => { e.preventDefault(); const name = cleanName(input.value); if (name) { d.close(); done(name); } };
  return input;
}
function askName(title, value, label, done) {
  const d = dialog(title), input = nameForm(d, value, label, done); d.showModal(); input.select(); input.focus();
}
// Changes a bookmark name or a comment. An empty box saves nothing.
function askText(title, value, lines, done) {
  const d = dialog(title), form = el('form', d), box = el(lines > 1 ? 'textarea' : 'input', form);
  box.value = value; box.setAttribute('aria-label', title);
  if (lines > 1) { box.rows = lines; box.style.cssText = 'flex:1;min-width:0;font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:8px 10px;resize:vertical'; }
  el('button', form, '', 'Save').type = 'submit';
  form.onsubmit = e => { e.preventDefault(); const text = box.value.trim(); if (text) { d.close(); done(text); } };
  d.showModal(); box.focus(); box.select();
}
// Choose a folder, or make a new one and move there at once.
function pickFolder(title, paths, current, done, make) {
  const d = dialog(title);
  ['', ...paths].forEach(p => {
    const b = el('button', d, 'to'); b.type = 'button';
    icon(b, 'folder'); el('span', b, '', p ? lastOf(p) : 'Top level'); b.title = p || 'Top level';
    b.style.paddingLeft = 8 + (p ? p.split('/').length - 1 : 0) * 18 + 'px';
    if (p === current) b.setAttribute('aria-current', 'true');
    b.onclick = () => { d.close(); done(p); };
  });
  nameForm(d, '', 'New and move', name => { make(name); done(name); });
  d.showModal();
}
function folderRow(box, path, shut, toggle, items) {
  const row = el('div', box, 'row'), name = button(row, lastOf(path), '', toggle);
  name.classList.add('dir'); name.classList.toggle('open', !shut); name.setAttribute('aria-expanded', !shut); icon(name, 'folder'); icon(name, 'chev');
  rowMenu(row, lastOf(path), items);
  const kids = el('div', box, 'kids'); kids.hidden = shut; return kids;
}
function folderMark(kids, ids) {
  const row = kids.previousSibling, b = el('span', row);
  b.dataset.files = JSON.stringify([...new Set(ids)]); row.insertBefore(b, row.querySelector('.dots'));
}
function tick(row, set, key, redraw) {
  const c = el('input', row); c.type = 'checkbox'; c.checked = set.has(key); c.setAttribute('aria-label', 'Select');
  c.onchange = () => { c.checked ? set.add(key) : set.delete(key); redraw(); };
}
function toolbar(root, set, keys, start, stop, redraw, newOne, move, remove) {
  const bar = el('div', root, set ? 'tbar' : 'tbar top');
  const add = (label, pic, fn, off) => {   // icon only; the name shows on hover and is read aloud
    const b = el('button', bar, pic === 'f_bin' ? 'danger' : ''); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
    icon(b, pic); b.disabled = !!off; b.onclick = fn;
  };
  if (!set) {
    add('New folder', 'f_new', newOne); bar.lastChild.classList.add('named'); el('span', bar.lastChild, '', 'New folder');
    add('Select', 'f_pick', start, !keys.length); return;
  }
  el('b', bar, '', set.size + ' selected');
  const all = set.size === keys.length;
  add(all ? 'Clear selection' : 'Select all', all ? 'f_none' : 'f_all', () => { if (all) set.clear(); else keys.forEach(k => set.add(k)); redraw(); });
  add('Move to folder', 'f_move', move, !set.size); add('Delete', 'f_bin', remove, !set.size); add('Done', 'f_done', stop);
}
// ---- Books fold in each list, and can hold their own folders. ----
const plainName = n => String(n || '').trim().toLowerCase().replace(/\.pdf$/, '');
const bookState = { bm: {}, hl: {}, cm: {} }, openSubs = new Set();
const placeOf = (kind, name, paths) => { const e = window.GROUPS && GROUPS.get('at|' + kind + '|' + plainName(name)); return e && paths.includes(e.to) ? e.to : ''; };
function shiftPlaces(kind, path, to) {
  if (window.GROUPS) GROUPS.all('at|' + kind + '|').forEach(e => { if (within(e.to, path)) GROUPS.set(e.id, true, to ? to + e.to.slice(path.length) : joinPath(upOf(path), e.to.slice(path.length + 1))); });
}
function moveFolder(path, paths, go) {
  pickFolder('Move folder ' + lastOf(path), paths.filter(p => !within(p, path)), upOf(path), up => {
    const to = joinPath(up, lastOf(path));
    if (to === path) return;
    if (paths.includes(to)) return say('A folder with that name already exists.');
    go(to);
  }, name => joinPath('', name));
}
// o: kind, name, items, field, row(parent, item), setSub(items, sub), moveBook(), redraw()
function bookGroup(box, o) {
  const state = bookState[o.kind], book = plainName(o.name), filtering = filterWords().length > 0;
  if (filtering) state.was = true;
  else if ((state.was || state.open === undefined) && typeof cur !== 'undefined' && cur) { state.open = plainName(cur.name); state.was = false; }
  const open = filtering || state.open === book, prefix = 'bk|' + o.kind + '|' + book + '|';
  const stored = window.GROUPS ? GROUPS.all(prefix).map(e => e.id.slice(prefix.length)) : [];
  const subs = [...new Set([...stored, ...o.items.map(x => x[o.field]).filter(Boolean)])].sort(byName);
  const add = name => { GROUPS.set(prefix + name, true); state.open = book; openSubs.add(prefix + name); };
  const group = el('div', box, 'group'), row = el('div', group, 'row'), head = el('div', row, 'gname');
  head.style.cssText = 'flex:1;min-width:0;cursor:pointer'; head.tabIndex = 0; head.title = o.name;
  head.setAttribute('role', 'button'); head.setAttribute('aria-expanded', open);
  el('span', head, 'bname', (open ? '▾ ' : '▸ ') + o.name);
  const { id: docId, f: docFile } = o.doc, meta = el('small', head);
  head.dataset.doc = docId;
  el('span', meta, '', docFile || !shown ? dated(infoOf(docId, o.name).modified) : 'Not on this device');
  el('span', meta).dataset.file = docId;
  head.onclick = () => { if (filtering) return; state.open = open ? null : book; o.redraw(); };
  head.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); head.onclick(); } };
  rowMenu(row, o.name, () => [
    ['New folder', () => askName('New folder in this book', '', 'Create', name => { add(name); o.redraw(); })],
    ['Move to folder', o.moveBook]
  ]);
  const body = el('div', group, 'kids'); body.hidden = !open;
  const draw = (parent, x) => {
    o.row(parent, x, () => pickFolder('Move within book', subs, x[o.field] || '', sub => { if (sub) openSubs.add(prefix + sub); o.setSub([x], sub); }, add));
  };
  subs.forEach(sub => {
    const here = o.items.filter(x => x[o.field] === sub);
    if (filtering && !here.length) return;
    const id = prefix + sub, shut = !filtering && !openSubs.has(id);
    const kids = folderRow(body, sub, shut, () => { shut ? openSubs.add(id) : openSubs.delete(id); o.redraw(); }, () => [
      ['Rename folder', () => askName('Rename folder', sub, 'Rename', name => {
        if (name === sub) return;
        if (subs.includes(name)) return say('A folder with that name already exists.');
        GROUPS.set(id, false); add(name); o.setSub(here, name);
      })],
      ['Delete folder', () => { if (confirm('Delete the folder "' + sub + '"? What is inside stays in the book.')) { GROUPS.set(id, false); o.setSub(here, ''); } }]
    ]);
    here.forEach(x => draw(kids, x));
  });
  o.items.filter(x => !x[o.field]).forEach(x => draw(body, x));
  return head;
}
// ---- Bookmarks. ----
let pickedMarks = null;
const redrawMarks = () => showMarks(bm);
const markName = x => (findPdf(x) || x).name;
const markTop = x => bmFolders.includes(x.folder) ? x.folder : placeOf('bm', markName(x), bmFolders);
function setMarkSub(list, sub) {
  const keys = new Set(list.map(x => x.key)), next = bm.map(b => keys.has(b.key) ? { ...b, sub } : b);
  showMarks(next); next.filter(b => keys.has(b.key)).forEach(b => queue('addBookmark', b));
}
function moveMarkBook(name) {
  const put = path => {
    GROUPS.set('at|bm|' + plainName(name), true, path); if (path) openFolders.add(path);
    const mine = bm.filter(x => x.folder && plainName(markName(x)) === plainName(name));
    mine.forEach(x => x.folder = ''); redrawMarks();
    if (mine.length) queue('moveBookmarks', mine.map(x => ({ key: x.key, folder: '' })));
  };
  pickFolder('Move book', bmFolders, placeOf('bm', name, bmFolders), put, path => addMarkFolder('', path));
}
function addMarkFolder(up, name) {
  const path = joinPath(up, name);
  if (!bmFolders.includes(path)) { bmFolders.push(path); saveFolders(); }
  openFolders.add(up); return path;
}
function moveMarks(list, path) {
  if (!list.length) return;
  list.forEach(x => x.folder = path); openFolders.add(path); pickedMarks = null; redrawMarks();
  queue('moveBookmarks', list.map(x => ({ key: x.key, folder: path })));
}
function dropMarks(list) {
  const gone = new Set(list.map(x => x.key)); pickedMarks = null;
  showMarks(bm.filter(x => !gone.has(x.key))); list.forEach(x => queue('deleteBookmark', x.key));
}
const chooseForMarks = (list, current) => pickFolder(list.length === 1 ? 'Move bookmark' : 'Move ' + list.length + ' bookmarks',
  bmFolders, current, path => moveMarks(list, path), name => addMarkFolder('', name));
function shiftMarkFolder(path, to) {
  const shift = p => within(p, path) ? to + p.slice(path.length) : p;
  const moved = bm.filter(x => x.folder && within(x.folder, path));
  shiftPlaces('bm', path, to);
  moved.forEach(x => x.folder = shift(x.folder));
  [...openFolders].forEach(p => { if (within(p, path)) openFolders.add(shift(p)); });
  bmFolders = bmFolders.map(shift); saveFolders(); redrawMarks();
  if (moved.length) queue('moveBookmarks', moved.map(x => ({ key: x.key, folder: x.folder })));
}
function renameMarkFolder(path) {
  askName('Rename folder', lastOf(path), 'Rename', name => {
    const to = joinPath(upOf(path), name); if (to === path) return;
    if (bmFolders.includes(to)) return say('A folder with that name already exists.');
    shiftMarkFolder(path, to);
  });
}
markLevel = (box, path) => {
  const filtering = filterWords().length > 0, hit = x => passes(markText(x));
  bmFolders.filter(p => upOf(p) === path && (!filtering || bm.some(x => within(markTop(x), p) && hit(x)))).forEach(p => {
    const shut = !filtering && !openFolders.has(p);
    const kids = folderRow(box, p, shut, () => { shut ? openFolders.add(p) : openFolders.delete(p); redrawMarks(); }, () => [
      ['New subfolder', () => askName('New subfolder of ' + lastOf(p), '', 'Create', name => { openFolders.add(p); addMarkFolder(p, name); redrawMarks(); })],
      ['Rename folder', () => renameMarkFolder(p)],
      ['Move folder', () => moveFolder(p, bmFolders, to => shiftMarkFolder(p, to))],
      ['Select all inside', () => { pickedMarks = new Set(bm.filter(x => markTop(x) && within(markTop(x), p)).map(x => x.key)); openFolders.add(p); redrawMarks(); }],
      ['Delete folder', () => { if (confirm('Delete the folder "' + lastOf(p) + '"? What is inside moves up one level.')) shiftPlaces('bm', p, ''); deleteFolder(p); }]
    ]);
    folderMark(kids, bm.filter(x => markTop(x) && within(markTop(x), p)).map(x => (findPdf(x) || x).id));
    if (!shut) markLevel(kids, p);
  });
  // Bookmarks in this folder, under one heading for each PDF, in page order.
  const groups = new Map();
  bm.filter(x => markTop(x) === path && hit(x)).forEach(x => {
    const f = findPdf(x), id = f ? f.id : x.id;
    if (!groups.has(id)) groups.set(id, { f, name: f ? f.name : x.name, list: [] });
    groups.get(id).list.push(x);
  });
  [...groups].sort(([a, x], [b, y]) => order(infoOf(a, x.name), infoOf(b, y.name))).forEach(([id, { f, name, list }]) => {
    list.sort((a, b) => a.page - b.page || (a.y || 0) - (b.y || 0));
    const head = bookGroup(box, { kind: 'bm', name, items: list, field: 'sub', redraw: redrawMarks, setSub: setMarkSub,
      doc: { id, f }, moveBook: () => moveMarkBook(name), row: (parent, x, within_) => bookmarkRow(parent, x, f, within_) });
  });
};
bookmarkRow = (parent, x, f, inBook) => {
  const row = el('div', parent, 'row bmk');
  const open = button(row, '', '', () => {
    if (pickedMarks) { pickedMarks.has(x.key) ? pickedMarks.delete(x.key) : pickedMarks.add(x.key); return redrawMarks(); }
    // Before the file list has loaded, try the bookmark's own file.
    const to = f || (!shown && x);
    if (to) return openDoc({ id: to.id, name: to.name, pdf: true }, x);
    showMessage(); say('This PDF is not on this device.');
  });
  el('span', open, 'label', x.label); el('span', open, 'pno', 'p. ' + x.page);
  open.title = x.label + ', page ' + x.page;
  row.dataset.pdf = f ? f.id : x.id; row.dataset.page = x.page;
  if (pickedMarks) return tick(row, pickedMarks, x.key, redrawMarks);
  rowMenu(row, x.label, () => [
    ['Rename', () => askText('Rename bookmark', x.label, 1, label => {
      const now = bm.find(b => b.key === x.key); if (!now || now.label === label) return;
      const next = { ...now, label };
      showMarks(bm.map(b => b.key === x.key ? next : b)); queue('addBookmark', next);
    })],
    ['Move within book', inBook],
    ['Move to folder', () => chooseForMarks([x], x.folder || '')],
    ['Select', () => { pickedMarks = new Set([x.key]); redrawMarks(); }],
    ['Delete', () => dropMarks([x])]
  ]);
};
showMarks = m => {
  bm = m; const root = $('marks'); root.textContent = '';
  const chosen = () => bm.filter(x => pickedMarks.has(x.key));
  if (pickedMarks) { const have = new Set(m.map(x => x.key)); pickedMarks.forEach(k => { if (!have.has(k)) pickedMarks.delete(k); }); }
  toolbar(root, pickedMarks, m.map(x => x.key),
    () => { pickedMarks = new Set(); redrawMarks(); }, () => { pickedMarks = null; redrawMarks(); }, redrawMarks,
    () => askName('New folder', '', 'Create', name => { addMarkFolder('', name); redrawMarks(); }),
    () => chooseForMarks(chosen(), ''),
    () => { const list = chosen(); if (confirm('Delete ' + list.length + ' bookmark(s)?')) dropMarks(list); });
  if (!m.length) el('div', root, 'note', 'Open a PDF and select ☆ to bookmark a page.');
  markLevel(root, '');
  if (m.length && filterWords().length && !m.some(x => passes(markText(x)))) noMatch(root, 'bookmarks');
  badges(); cacheState();
};
if (bm.length || bmFolders.length || $('marks').childElementCount) showMarks(bm);
// ---- The Highlights and Comments list. ----
const box = document.createElement('div'); box.id = 'notes'; box.className = 'panel'; box.hidden = true; $('grip').before(box);
const nav = document.createElement('button'); nav.dataset.p = 'notes'; nav.textContent = 'Notes'; nav.title = 'Highlights and comments';
document.querySelector('#side [data-p="saved"]').before(nav);
ICONS.notes = 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5'; icon(nav, 'notes');
function openPanel() { panel('notes'); $('heading').textContent = 'Highlights and comments'; list(); }
nav.onclick = () => {
  const shut = document.body.classList.contains('nosb');
  if (!shut && nav.classList.contains('on')) return sidebar(false);
  openPanel(); if (shut) sidebar(true); sync();
};
// Highlight folders are their own list. It is kept and synced like the notes of one more file.
const FOLDERS = '_folders';
const folderDoc = () => Object.values(db).find(r => r.id === FOLDERS) || (db[FOLDERS] = { id: FOLDERS, n: FOLDERS, s: 0, h: '', items: [] });
const folderItems = () => Object.values(db).filter(r => r.id === FOLDERS).flatMap(r => r.items);
// Kept in the folder list, marked deleted so that pages without this feature pass over them.
window.GROUPS = {
  get: id => folderItems().filter(x => x.id === id).sort((a, b) => b.t - a.t).find(() => true),
  all: prefix => folderItems().filter(x => x.on && String(x.id).startsWith(prefix)),
  set: (id, on, to) => {
    const d = folderDoc(), old = d.items.find(x => x.id === id), entry = { id, del: true, on, to, t: Date.now() };
    old ? Object.assign(old, entry) : d.items.push(entry); d.dirty = true; save(); soon();
  }
};
if (bm.length || bmFolders.length) redrawMarks();
// Comments have their own folders. Until first moved, a comment stays where its highlight was.
const topField = () => tab === 'cm' ? 'cfolder' : 'folder';
const topOwn = x => (tab === 'cm' ? x.cfolder ?? x.folder : x.folder) || '';
const noteFolders = () => [...new Set(tab === 'cm'
  ? [...GROUPS.all('cm|').map(e => e.id.slice(3)), ...Object.values(db).filter(r => r.id !== FOLDERS).flatMap(r => r.items).filter(x => !x.del && x.note).map(topOwn).filter(Boolean)]
  : folderItems().filter(x => !x.del).map(x => x.id))].sort(byName);
let openNotes; try { openNotes = new Set(JSON.parse(localStorage.getItem('noteFolders:v1')) || []); } catch (e) { openNotes = new Set(); }
const keepOpen = () => { try { localStorage.setItem('noteFolders:v1', JSON.stringify([...openNotes])); } catch (e) {} };
let pickedNotes = null;
function setFolder(path, live) {
  if (tab === 'cm') return GROUPS.set('cm|' + path, live);
  const d = folderDoc(), old = d.items.find(x => x.id === path), entry = { id: path, del: !live, t: Date.now() };
  old ? Object.assign(old, entry) : d.items.push(entry); d.dirty = true;
}
function done() { save(); refresh(); soon(); }
function addNoteFolder(up, name) {
  const path = joinPath(up, name);
  if (!noteFolders().includes(path)) setFolder(path, true);
  openNotes.add(up); keepOpen(); done(); return path;
}
// Changes several highlights, then saves and redraws once.
function changeAll(items, edit) {
  const all = new Set(items);
  Object.values(db).forEach(r => { if (r.items.some(x => all.has(x))) r.dirty = true; });
  items.forEach(x => {
    if ('folder' in edit && x.note && x.cfolder === undefined) x.cfolder = x.folder || '';
    Object.assign(x, edit, { t: Date.now() });
  }); done();
}
const live = () => Object.values(db).filter(r => r.id !== FOLDERS).flatMap(r => r.items.filter(x => !x.del && (tab === 'hl' || x.note)));
const chooseForNotes = (items, current) => pickFolder(items.length === 1 ? 'Move highlight' : 'Move ' + items.length + ' highlights', noteFolders(), current,
  path => { openNotes.add(path); keepOpen(); pickedNotes = null; changeAll(items, { [topField()]: path }); }, name => addNoteFolder('', name));
function dropNotes(items, ask) {
  const withNote = items.some(x => x.note);
  if ((ask || withNote) && !confirm('Delete ' + items.length + ' highlight(s)?' + (withNote ? ' Their comments are removed too.' : ''))) return;
  pickedNotes = null; changeAll(items, { del: true });
}
// Renames a folder, or with no new path removes it and lifts what was inside up one level.
function shiftNoteFolder(path, to) {
  const up = upOf(path);
  const shift = p => to ? to + p.slice(path.length) : p === path ? up : joinPath(up, p.slice(path.length + 1));
  noteFolders().filter(p => within(p, path)).forEach(p => {
    setFolder(p, false); const next = shift(p); if (next && next !== up) setFolder(next, true);
    if (openNotes.has(p)) openNotes.add(next);
  });
  keepOpen();
  shiftPlaces(tab, path, to);
  const inside = Object.values(db).filter(r => r.id !== FOLDERS).flatMap(r => r.items).filter(x => topOwn(x) && within(topOwn(x), path));
  const all = new Set(inside);
  Object.values(db).forEach(r => { if (r.items.some(x => all.has(x))) r.dirty = true; });
  inside.forEach(x => {
    if (tab === 'hl' && x.note && x.cfolder === undefined) x.cfolder = x.folder || '';
    Object.assign(x, { [topField()]: shift(topOwn(x)), t: Date.now() });
  }); done();
}
function noteRow(parent, r, x, inBook) {
  const row = el('div', parent, 'row nrow'), b = el('button', row, 'anitem c' + x.c);
  el('small', b, '', 'Page ' + x.p); b.append(x.text);
  const at = findPdf({ id: r.id, name: r.n, file: { n: r.n, s: r.s, h: r.h } });
  row.dataset.pdf = at ? at.id : r.id; row.dataset.page = x.p;
  if (x.note) el('i', b, '', x.note);
  b.onclick = () => {
    if (pickedNotes) { pickedNotes.has(x) ? pickedNotes.delete(x) : pickedNotes.add(x); return list(); }
    const f = findPdf({ id: r.id, name: r.n, file: { n: r.n, s: r.s, h: r.h } });
    if (!f) return say('This PDF is not on this device.');
    goal = x.id; openDoc({ id: f.id, name: f.name, pdf: true }, { page: x.p }); repaintSoon();
  };
  if (pickedNotes) return tick(row, pickedNotes, x, list);
  rowMenu(row, x.text.slice(0, 40), () => [
    ['Move within book', inBook],
    ['Move to folder', () => chooseForNotes([x], topOwn(x))],
    ['Select', () => { pickedNotes = new Set([x]); list(); }],
    ...(x.note ? [
      ['Edit comment', () => askText('Edit comment', x.note, 4, note => changeAll([Object.values(db).flatMap(d => d.items).find(y => y.id === x.id) || x], { note }))],
      ['Delete comment', () => { if (confirm('Delete this comment? The highlight stays.')) changeAll([x], { note: '' }); }]
    ] : []),
    ['Delete highlight', () => dropNotes([x])]
  ]);
}
function noteLevel(parent, path, folders, shownItems) {
  folders.filter(p => upOf(p) === path).forEach(p => {
    const shut = !filterWords().length && !openNotes.has(p);
    const kids = folderRow(parent, p, shut, () => { shut ? openNotes.add(p) : openNotes.delete(p); keepOpen(); list(); }, () => [
      ['New subfolder', () => askName('New subfolder of ' + lastOf(p), '', 'Create', name => { openNotes.add(p); addNoteFolder(p, name); })],
      ['Rename folder', () => askName('Rename folder', lastOf(p), 'Rename', name => {
        const to = joinPath(upOf(p), name); if (to === p) return;
        if (noteFolders().includes(to)) return say('A folder with that name already exists.');
        shiftNoteFolder(p, to);
      })],
      ['Move folder', () => moveFolder(p, folders, to => shiftNoteFolder(p, to))],
      ['Select all inside', () => { pickedNotes = new Set(shownItems.flatMap(([r, items]) => items.filter(x => { const at = topOwn(x) || placeOf(tab, r.n, folders); return at && within(at, p); }))); openNotes.add(p); keepOpen(); list(); }],
      ['Delete folder', () => { if (confirm('Delete the folder "' + lastOf(p) + '"? What is inside moves up one level.')) shiftNoteFolder(p, ''); }]
    ]);
    folderMark(kids, shownItems.filter(([r, items]) => items.some(x => { const at = folders.includes(topOwn(x)) ? topOwn(x) : placeOf(tab, r.n, folders); return at && within(at, p); }))
      .map(([r]) => { const f = findPdf({ id: r.id, name: r.n, file: { n: r.n, s: r.s, h: r.h } }); return f ? f.id : r.id; }));
    if (!shut) noteLevel(kids, p, folders, shownItems);
  });
  shownItems.forEach(([r, items]) => {
    const here = items.filter(x => (folders.includes(topOwn(x)) ? topOwn(x) : placeOf(tab, r.n, folders)) === path); if (!here.length) return;
    const field = tab === 'cm' ? 'csub' : 'sub';
    const pdf = findPdf({ id: r.id, name: r.n, file: { n: r.n, s: r.s, h: r.h } });
    bookGroup(parent, { kind: tab, name: r.n, doc: { id: pdf ? pdf.id : r.id, f: pdf }, items: here, field, redraw: list, row: (into, x, inBook) => noteRow(into, r, x, inBook),
      setSub: (some, sub) => changeAll(some, { [field]: sub }),
      moveBook: () => {
        const put = to => {
          GROUPS.set('at|' + tab + '|' + plainName(r.n), true, to); if (to) { openNotes.add(to); keepOpen(); }
          changeAll(r.items.filter(x => !x.del && (tab === 'hl' || x.note)), { [topField()]: '' });
        };
        pickFolder('Move book', folders, placeOf(tab, r.n, folders), put, name => addNoteFolder('', name));
      } });
  });
}
function list() {
  box.textContent = '';
  const tabs = el('div', box, 'antabs');
  [['hl', 'Highlights'], ['cm', 'Comments']].forEach(([k, label]) => el('button', tabs, tab === k ? 'on' : '', label).onclick = () => { tab = k; pickedNotes = null; list(); });
  if (problem) el('div', box, 'note', problem);
  const shownItems = Object.values(db).filter(r => r.id !== FOLDERS).sort((a, b) => a.n.localeCompare(b.n))
    .map(r => [r, r.items.filter(x => !x.del && (tab === 'hl' || x.note) && passes([r.n, x.text, x.note, x.folder].join(' '))).sort((a, b) => a.p - b.p)]).filter(([, items]) => items.length);
  const all = shownItems.flatMap(([, items]) => items);
  if (pickedNotes) pickedNotes.forEach(x => { if (!all.includes(x)) pickedNotes.delete(x); });
  toolbar(box, pickedNotes, all,
    () => { pickedNotes = new Set(); list(); }, () => { pickedNotes = null; list(); }, list,
    () => askName('New folder', '', 'Create', name => addNoteFolder('', name)),
    () => chooseForNotes([...pickedNotes], ''),
    () => dropNotes([...pickedNotes], true));
  noteLevel(box, '', noteFolders(), shownItems);
  if (!all.length) el('div', box, 'note', tab === 'hl' ? 'Select text in a PDF to highlight it.' : 'Tap a highlight and choose Comment.');
  badges();
}
function refresh() { paintNotes(); if (!box.hidden) list(); if (!$('marks').hidden) redrawMarks(); }
// The search box at the top filters this list too.
$('q').addEventListener('input', () => setTimeout(() => { if (!box.hidden) list(); }, 250));
// ---- One file per PDF in your Drive, in the folder "Library notes". ----
const ask = (name, arg) => typeof remote === 'function' ? connect().then(() => remote(name, arg)) : call(name, arg);
function merge(doc) {
  const key = records(doc)[0] || uid(), r = db[key] || (db[key] = { id: doc.id, n: doc.n, s: doc.s, h: doc.h, items: [] });
  doc.items.forEach(x => { const i = r.items.findIndex(y => y.id === x.id); if (i < 0) r.items.push(x); else if (x.t > r.items[i].t) r.items[i] = x; });
}
async function sync() {
  if (syncing) return soon();
  syncing = true;
  try {
    for (const r of Object.values(db).filter(r => r.dirty)) {
      const sent = JSON.stringify(r.items);
      merge(await ask('saveNotes', { id: r.id, n: r.n, s: r.s, h: r.h, items: r.items }));
      if (JSON.stringify(r.items) === sent) r.dirty = false;
    }
    (await ask('getNotes')).forEach(merge); problem = ''; save(); if (!pop) refresh();
  } catch (e) {
    problem = 'Saved on this device, not yet in your Drive: ' + e.message; if (!box.hidden) list();
  } finally { syncing = false; }
}
function soon() { clearTimeout(timer); timer = setTimeout(sync, 2000); }
addEventListener('online', soon);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(); });
if (was.panel === 'notes') openPanel();
soon(); repaintSoon();
// Nesting, export/import and auto-arrange for bookmarks, highlights and comments.
(() => {
const F = { bm: 'sub', hl: 'sub', cm: 'csub' }, MAX = 4;   // chapter + 3 levels
const idOf = x => x.key || x.id, up = p => p.split('/').slice(0, -1).join('/');
const bare = v => v[0] === '@' && !v.includes('/');
const squash = s => String(s).replace(/\s+/g, '');
MENU['Move under'] = 'f_in';
const menu = rowMenu;
rowMenu = (row, name, items) => menu(row, name, () => items().map(a => a[0] === 'Move within book' ? ['Move under', a[1]] : a));

const base = bookGroup;
bookGroup = (box, o) => {
  const head = base(box, { ...o, items: [] }), body = head.parentNode.nextSibling;
  body.textContent = '';
  const field = o.field, prefix = 'bk|' + o.kind + '|' + plainName(o.name) + '|';
  const ids = new Map(o.items.map(x => ['@' + idOf(x), x]));
  const alive = v => !v || v[0] !== '@' || ids.has(v.split('/')[0]) ? v : '';
  const at = x => alive(x[field] || '');
  const folders = new Set();
  [...GROUPS.all(prefix).map(e => e.id.slice(prefix.length)), ...o.items.map(at)].forEach(p => {
    for (p = alive(p); p && !bare(p); p = up(p)) folders.add(p);
  });
  const kids = n => [...[...folders].filter(p => up(p) === n).sort(byName),
    ...o.items.filter(x => at(x) === n).sort((a, b) => (a.page || a.p) - (b.page || b.p) || (a.y || 0) - (b.y || 0)).map(x => '@' + idOf(x))];
  const parent = n => bare(n) ? at(ids.get(n)) : up(n);
  const depth = (n, seen = 0) => n && seen < 9 ? 1 + depth(parent(n), seen + 1) : 0;
  const height = (n, seen = 0) => 1 + Math.max(0, ...(seen < 9 ? kids(n).map(k => height(k, seen + 1)) : []));
  const inside = (n, top) => { for (let i = 0; n && i < 9; n = parent(n), i++) if (n === top) return true; return false; };
  const label = n => bare(n) ? ids.get(n).label || ids.get(n).text : n.split('/').pop();
  const move = x => {
    const me = '@' + idOf(x), d = dialog('Move under');
    const add = (n, level) => {
      if (n && (inside(n, me) || depth(n) + height(me) > MAX)) return;
      const b = el('button', d, 'to', n ? label(n).slice(0, 70) : 'Top of book'); b.type = 'button';
      b.style.paddingLeft = 8 + level * 18 + 'px';
      b.onclick = () => { d.close(); openSubs.add(prefix + n); o.setSub([x], n); };
      kids(n).forEach(k => add(k, level + 1));
    };
    add('', 0); d.showModal();
  };
  const newFolder = n => askName('New folder', '', 'Create', name => {
    openSubs.add(prefix + n); GROUPS.set(prefix + (n ? n + '/' : '') + name.replace(/[\/@]/g, '-'), true); o.redraw();
  });
  const repath = (n, to, gone) => {
    const turn = v => v === n ? to : v.startsWith(n + '/') ? (to ? to + '/' : '') + v.slice(n.length + 1) : v;
    [...folders].filter(p => p === n || p.startsWith(n + '/')).forEach(p => {
      GROUPS.set(prefix + p, false); if (!(gone && p === n)) GROUPS.set(prefix + turn(p), true);
      if (openSubs.has(prefix + p)) openSubs.add(prefix + turn(p));
    });
    o.items.filter(x => turn(at(x)) !== at(x)).forEach(x => o.setSub([x], turn(at(x))));
    o.redraw();
  };
  const target = (row, n, me) => {
    row.dnd = {
      body, me,
      can: k => at(ids.get(k)) !== n && !(n && (inside(n, k) || depth(n) + height(k) > MAX)),
      go: k => { openSubs.add(prefix + n); o.setSub([ids.get(k)], n); }
    };
  };
  target(head.parentNode, '');
  const draw = (into, n) => {
    const shut = !filterWords().length && !openSubs.has(prefix + n);
    const flip = () => { shut ? openSubs.add(prefix + n) : openSubs.delete(prefix + n); o.redraw(); };
    if (bare(n)) {
      o.row(into, ids.get(n), () => move(ids.get(n)));
      const row = into.lastChild;
      target(row, n, n);
      if (!kids(n).length) return;
      const t = el('button', row, 'tw'); t.type = 'button'; t.setAttribute('aria-expanded', !shut); t.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
      t.title = 'Show or hide what is under this'; t.onclick = flip; row.prepend(t);
      const sub = el('div', into, 'kids'); sub.hidden = shut; kids(n).forEach(k => draw(sub, k));
    } else {
      const sub = folderRow(into, n, shut, flip, () => [
        ...(depth(n) < MAX - 1 ? [['New subfolder', () => newFolder(n)]] : []),
        ['Rename folder', () => askName('Rename folder', label(n), 'Rename', name => {
          const to = (up(n) ? up(n) + '/' : '') + name.replace(/[\/@]/g, '-');
          if (folders.has(to)) return say('A folder with that name already exists.');
          repath(n, to, false);
        })],
        ['Delete folder', () => { if (confirm('Delete this folder? What is inside moves up one level.')) repath(n, up(n), true); }]]);
      target(sub.previousSibling, n);
      kids(n).forEach(k => draw(sub, k));
    }
  };
  kids('').forEach(n => draw(body, n));
  return head;
};

// New folder shows its icon only, like Select.
document.head.appendChild(document.createElement('style')).textContent =
  '.tbar.top button.named{width:34px!important;padding:0!important;justify-content:center}.tbar.top button.named span{display:none}aside:has(#marks:not([hidden]) .tbar.top,#notes:not([hidden]) .tbar.top) #heading{padding-right:84px}';
// ---- Drag an item onto another item, a folder or the book title. ----
document.head.appendChild(document.createElement('style')).textContent =
  ':is(#marks,#notes) .group .row{position:relative}:is(#marks,#notes) .group .kids .row.bmk>.item{padding-left:30px!important}:is(#marks,#notes) .group .kids .nrow>.anitem{margin-left:28px}' +
  ':is(#marks,#notes) .group .kids .kids{margin:0 0 0 20px!important;padding:0!important;border-left:2px solid var(--line)}' +
  '.group .row>button.tw{position:absolute;z-index:2;left:2px;top:50%;transform:translateY(-50%);width:24px;height:30px;min-width:0!important;padding:5px 3px;border:0;border-radius:6px!important;background:none!important;color:inherit;cursor:pointer}.tw svg{display:block;width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2}.tw[aria-expanded=true] svg{transform:rotate(90deg)}' +
  ':is(#marks,#notes) .group .row{user-select:none;-webkit-user-select:none}.dropon{outline:2px solid #0b57d0;outline-offset:-2px;background:#0b57d022!important}body.dragging,body.dragging *{cursor:grabbing!important}';
const rowOf = e => { for (let n = e; n; n = n.parentElement) if (n.dnd) return n; return null; };
addEventListener('pointerdown', e => {
  const from = rowOf(e.target);
  if (e.button || e.pointerType === 'touch' || !from || !from.dnd.me || e.target.closest('.dots,.tw,input')) return;
  let over = null, moved = false;
  const { me, body } = from.dnd;
  const drag = m => {
    if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 6) return;
    moved = true; document.body.classList.add('dragging');
    let box = body; while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (box) { const r = box.getBoundingClientRect(); if (m.clientY < r.top + 60) box.scrollTop -= 14; else if (m.clientY > r.bottom - 60) box.scrollTop += 14; }
    const row = rowOf(document.elementFromPoint(m.clientX, m.clientY));
    if (over) over.classList.remove('dropon');
    over = row && row.dnd.body === body && row.dnd.can(me) ? row : null;
    if (over) over.classList.add('dropon');
  };
  const end = u => {
    removeEventListener('pointermove', drag); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    document.body.classList.remove('dragging');
    if (over) over.classList.remove('dropon');
    if (!moved) return;
    // The release of a drag must not also open the bookmark.
    const stop = c => { c.stopPropagation(); c.preventDefault(); };
    addEventListener('click', stop, true); setTimeout(() => removeEventListener('click', stop, true));
    if (over && u.type === 'pointerup') over.dnd.go(me);
  };
  addEventListener('pointermove', drag); addEventListener('pointerup', end); addEventListener('pointercancel', end);
});

// Deleting a parent lifts its children one level.
const lifted = (all, gone, field) => all.filter(x => !gone.includes(x)).flatMap(x => {
  const p = gone.find(g => x[field] === '@' + idOf(g)); return p ? [[x, p[field] || '']] : [];
});
const drop = dropMarks;
dropMarks = list => { const moves = lifted(bm, list, 'sub'); drop(list); moves.forEach(([x, v]) => setMarkSub([x], v)); };
const dropN = dropNotes;
dropNotes = (items, ask) => {
  const f = F[tab], moves = lifted(live(), items, f); dropN(items, ask);
  if (items.every(x => x.del)) moves.forEach(([x, v]) => changeAll([x], { [f]: v }));
};

// ---- The open book. ----
const opened = () => cur && cur.pdf !== false && cur.doc ? plainName(cur.name) : (say('Open the PDF first.'), null);
const marksOf = book => bm.filter(x => plainName(markName(x)) === book);
const notesOf = book => Object.values(db).filter(r => r.id !== FOLDERS && plainName(r.n) === book).flatMap(r => r.items.filter(x => !x.del));
async function readPages() {
  const t = cur, out = [];
  for (let n = 1; n <= t.doc.numPages; n++) {
    if (n % 20 === 1) say('Reading page ' + n + ' of ' + t.doc.numPages);
    const page = await t.doc.getPage(n), view = page.getViewport({ scale: 1 }), spots = [];
    let text = '';
    (await page.getTextContent()).items.forEach(i => {
      const s = squash(i.str); if (!s) return;
      spots.push([text.length, view.convertToViewportPoint(i.transform[4], i.transform[5])[1] / view.height]); text += s;
    });
    const ocr = t.ocr && t.ocr.pages[n];
    if (text.length < 200 && ocr && ocr.text) { text = squash(ocr.text); spots.length = 0; }
    out.push({ n, text, low: text.toLowerCase(), spots });
  }
  return out;
}
async function exportMarks() {
  const book = opened(); if (!book) return;
  const pages = await readPages();
  const marks = marksOf(book).map(x => {
    const p = pages[x.page - 1], spot = p && p.spots.find(s => s[1] >= (x.y || 0) - .01);
    return { ...x, anchor: p ? p.text.substr(spot ? spot[0] : 0, 80) : '' };
  });
  const folders = {};
  Object.keys(F).forEach(k => { const pre = 'bk|' + k + '|' + book + '|'; folders[k] = GROUPS.all(pre).map(e => e.id.slice(pre.length)); });
  const a = el('a', document.body);
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, book, marks, notes: notesOf(book), folders })], { type: 'application/json' }));
  a.download = book + ' - marks.json'; a.click(); a.remove(); say('Exported.');
}
// Exact text first (ignoring spaces and capitals). Otherwise the page sharing most pieces, for review.
function find(pages, quote, pre, old) {
  const q = squash(quote).toLowerCase(), before = squash(pre || '').toLowerCase();
  let best = null;
  if (q.length > 3) pages.forEach(p => {
    for (let i = p.low.indexOf(q); i >= 0; i = p.low.indexOf(q, i + 1)) {
      const score = (before && p.low.slice(0, i).endsWith(before.slice(-12)) ? 10000 : 0) - Math.abs(p.n - old);
      if (!best || score > best.score) best = { p, i, score, sure: true, len: q.length };
    }
  });
  if (best) return best;
  const bits = q.match(/.{12}/g) || [];
  let top = 0, page = pages[Math.min(old, pages.length) - 1];
  pages.forEach(p => { const n = bits.filter(b => p.low.includes(b)).length; if (n > top) { top = n; page = p; } });
  return { p: page, sure: false };
}
async function importMarks(file) {
  const book = opened(); if (!book) return;
  const data = JSON.parse(await file.text());
  if (data.v !== 1) return say('This is not a marks file.');
  if (!confirm('Import marks from "' + data.book + '" into "' + cur.name + '"?')) return;
  const target = cur, pages = await readPages();
  if (cur !== target) return say('The book changed. Import again.');
  const map = {}, newMarks = [], newNotes = [], haveM = marksOf(book), haveN = notesOf(book);
  let review = 0;
  const flag = (y, f) => { y[f] = 'Needs review'; review++; };
  data.marks.forEach(x => {
    let m = find(pages, x.anchor || x.label, '', x.page);
    if (!m.sure) { const other = find(pages, x.label, '', x.page); if (other.sure) m = other; }
    const dup = haveM.find(h => h.label === x.label && h.page === m.p.n);
    if (dup) { map[x.key] = dup.key; return; }
    const spot = m.sure && [...m.p.spots].reverse().find(s => s[0] <= m.i);
    const { anchor, file: oldFile, ...rest } = x;
    const y = { ...rest, key: 'bm_' + uid(), id: target.id, name: target.name, page: m.p.n, top: m.p.n, y: spot ? Math.max(0, spot[1] - .05) : 0 };
    map[x.key] = y.key; newMarks.push(y); if (!m.sure) flag(y, 'sub');
  });
  data.notes.forEach(x => {
    const m = find(pages, x.q, x.pre, x.p), q = m.sure ? m.p.text.substr(m.i, m.len) : x.q;
    const dup = haveN.find(h => h.p === m.p.n && h.q === q);
    if (dup) { map[x.id] = dup.id; if (x.note && !dup.note) change(dup, { note: x.note }); return; }
    const y = { ...x, id: uid(), p: m.p.n, q, pre: m.sure ? m.p.text.slice(Math.max(0, m.i - 30), m.i) : x.pre, t: Date.now() };
    map[x.id] = y.id; newNotes.push(y); if (!m.sure) { flag(y, 'sub'); y.csub = 'Needs review'; }
  });
  const remap = v => (v || '').replace(/^@([^\/]+)/, (all, id) => map[id] ? '@' + map[id] : all);
  Object.entries(data.folders).forEach(([k, list]) => list.forEach(p => GROUPS.set('bk|' + k + '|' + book + '|' + remap(p), true)));
  newMarks.forEach(y => { y.sub = remap(y.sub); queue('addBookmark', y); });
  if (newNotes.length) {
    newNotes.forEach(y => { y.sub = remap(y.sub); y.csub = remap(y.csub); });
    const info = infoFor(target), key = records(info)[0] || uid(), r = db[key] || (db[key] = { ...info, items: [] });
    r.items.push(...newNotes); r.dirty = true;
  }
  save(); soon(); showMarks(bm.concat(newMarks)); refresh();
  say('Added ' + newMarks.length + ' bookmarks and ' + newNotes.length + ' highlights. Needs review: ' + review + '.');
}
// Puts unplaced items under their section number: 1.5 in "Chapter 1", 1.5.3 under 1.5.
function autoArrange() {
  const book = opened(); if (!book) return;
  [['bm', marksOf(book)], ['hl', notesOf(book)], ['cm', notesOf(book).filter(x => x.note)]].forEach(([kind, items]) => {
    const f = F[kind], num = new Map();
    items.forEach(x => { const n = String(x.label || x.text).match(/^\s*(\d+(\.\d+){1,3})(?!\d)/); if (n) num.set(n[1], x); });
    num.forEach((x, n) => {
      if (x[f]) return;
      const parts = n.split('.');
      let under = 'Chapter ' + parts[0];
      for (let i = parts.length - 1; i > 1; i--) { const p = num.get(parts.slice(0, i).join('.')); if (p) { under = '@' + idOf(p); break; } }
      if (under[0] !== '@') GROUPS.set('bk|' + kind + '|' + book + '|' + under, true);
      kind === 'bm' ? setMarkSub([x], under) : changeAll([x], { [f]: under });
    });
  });
  redrawMarks(); say('Arranged by section number.');
}
const show = showMarks;
showMarks = m => {
  show(m);
  const bar = el('div', $('marks'), 'tbar'), pick = el('input', bar);
  pick.type = 'file'; pick.accept = '.json'; pick.hidden = true;
  pick.onchange = () => { if (pick.files[0]) importMarks(pick.files[0]).catch(() => say('Import failed.')); pick.value = ''; };
  [['Export', () => exportMarks().catch(() => say('Export failed.'))], ['Import', () => pick.click()], ['Auto-arrange', autoArrange]]
    .forEach(([name, go]) => { const b = el('button', bar, '', name); b.type = 'button'; b.title = name + ' (open book)'; b.onclick = go; });
  $('marks').prepend(bar);
};
showMarks(bm);
})();
})();
// ---- Zoom bar: faded until the mouse is on it or it is touched. ----
// ---- Reading themes, in the reader's ⋮ menu. ----
(() => {
  const menu = document.getElementById('menu'), last = [...menu.querySelectorAll('h3')].pop();
  const THEMES = [['light', 'Light', '#fff', '#1b2b36'], ['sepia', 'Sepia', '#f6ecd6', '#4a3b28'], ['green', 'Green', '#d7ebd3', '#1f3524'],
    ['dark', 'Dark', '#1f1f1f', '#dedede'], ['black', 'Black', '#000', '#fff']];
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = THEMES.slice(1).map(([k, , bg, ink]) => `body[data-theme=${k}] #view{background:${bg};color:${ink}}
body[data-theme=${k}] #view .pg{background:${bg}}`).join('') + `
body[data-theme=sepia] #view :is(canvas,.fig img),body[data-theme=green] #view :is(canvas,.fig img){mix-blend-mode:multiply}
body[data-theme=dark] #view :is(canvas,.fig img){filter:invert(.88) hue-rotate(180deg)}
body[data-theme=black] #view :is(canvas,.fig img){filter:invert(1) hue-rotate(180deg)}
body:is([data-theme=dark],[data-theme=black]) #view :is(.an,.hl){mix-blend-mode:normal;opacity:.35}
body:is([data-theme=dark],[data-theme=black]) #view>:not(.pg){color:inherit}
body.night main::after{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;background:#ffb259;mix-blend-mode:multiply;opacity:.35}
#themes{grid-template-columns:repeat(3,1fr)}
#themes .sw{width:34px;height:34px;border-radius:50%;border:1px solid #9aa7b1;display:flex;align-items:center;justify-content:center;font-weight:600}`;
  const title = document.createElement('h3'); title.textContent = 'Theme';
  const grid = document.createElement('div'); grid.className = 'grid'; grid.id = 'themes';
  last.before(title, grid);
  let theme = 'light', night = false;
  try { theme = localStorage.getItem('theme:v1') || 'light'; night = localStorage.getItem('night:v1') === '1'; } catch (e) {}
  const button = (key, name, bg, ink, mark) => {
    const b = document.createElement('button'), sw = document.createElement('span'), label = document.createElement('span');
    b.dataset.theme = key; sw.className = 'sw'; sw.textContent = mark; sw.style.background = bg; sw.style.color = ink;
    label.textContent = name; b.append(sw, label); grid.append(b); return b;
  };
  THEMES.forEach(([k, name, bg, ink]) => button(k, name, bg, ink, 'Aa').onclick = () => { theme = k; apply(); });
  const moon = button('night', 'Night light', '#ffd9a8', '#5a3500', '☾');
  moon.onclick = () => { night = !night; apply(); };
  function apply() {
    document.body.dataset.theme = theme; document.body.classList.toggle('night', night);
    grid.querySelectorAll('button').forEach(b => {
      const on = b === moon ? night : b.dataset.theme === theme;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    try { localStorage.setItem('theme:v1', theme); localStorage.setItem('night:v1', night ? '1' : ''); } catch (e) {}
  }
  apply();
})();
// ---- The theme also colours the bars, sidebar and menus. ----
(() => {
  // panel, text, muted text, lines, fields and hover, selected
  const T = { sepia: ['#f6ecd6', '#4a3b28', '#7a6a52', '#e0d2b4', '#ece0c4', '#e3cfa4'], green: ['#d7ebd3', '#1f3524', '#4f6a53', '#bcd6b8', '#c6e0c2', '#aed0a9'],
    dark: ['#1f1f1f', '#e3e3e3', '#a8a8a8', '#3a3a3a', '#2d2d2d', '#27496d'], black: ['#000', '#e8e8e8', '#9a9a9a', '#2e2e2e', '#1c1c1c', '#1d3a57'] };
  document.head.appendChild(document.createElement('style')).textContent = Object.entries(T).map(([k, [panel, ink, mute, line, soft, sel]]) => {
    const b = 'body[data-theme=' + k + ']';
    return `${b}{--panel:${panel};--bg:${soft};--ink:${ink};--mute:${mute};--line:${line};background:${panel};color:${ink}}
${b} :is(header,#side,aside,#switch,#tools,#tabs,#menu,#rowMenu,#choose,#anPop){background:${panel};color:${ink};border-color:${line}}
${b} :is(.search,.search:focus-within,#find,#find:focus){background:${soft};color:${ink}}
${b} :is(#burger){color:${ink}}
${b} :is(#burger:hover,aside .item:hover,aside .panel>.row:hover,#side button:hover .ic,#menu .grid button:hover,#rowMenu button:hover,#choose button:hover){background:${soft}}
${b} :is(aside .item.cur,#tabs .row.on,#modes .on,#menu .grid button.on,#menu .grid button.on .ic,#choose .on,.antabs .on,#shelf .sh-tabs .on){background:${sel};color:${ink}}
:where(${b}) .ic{color:${mute}}`;
  }).join('\n') + `
body:is([data-theme=dark],[data-theme=black]){color-scheme:dark}
body:is([data-theme=dark],[data-theme=black]) #side .on{color:#8ab4f8}
body:is([data-theme=dark],[data-theme=black]) #float{background:#3a3a3aee;border:1px solid #fff8}
body:is([data-theme=dark],[data-theme=black]) #view :is(.an,.hl){opacity:.4}`;
})();
// ---- Reading progress: line under the toolbar, label and page slider above the zoom bar. ----
(() => {
  const view = document.getElementById('view'), float = document.getElementById('float'), main = view.parentNode;
  document.head.appendChild(document.createElement('style')).textContent = `
#total{display:inline!important;font-size:12px}
#readLine{flex:none;height:3px;background:var(--line)}#readLine i{display:block;height:100%;width:0;background:#0b57d0}
body:is([data-theme=dark],[data-theme=black]) #readLine i{background:#8ab4f8}
#prog{position:absolute;left:50%;bottom:68px;transform:translateX(-50%);z-index:2;width:min(360px,calc(100% - 32px));padding:6px 14px;border-radius:18px;background:#1f2d38ee;color:#fff;text-align:center;font-size:12px;font-variant-numeric:tabular-nums;opacity:0;visibility:hidden;transition:opacity .3s,visibility .3s}
#prog input{display:block;width:100%;height:24px;margin:0;padding:0;border:0;background:none;accent-color:#8ab4f8;cursor:pointer;touch-action:none}
#prog.show{opacity:1;visibility:visible}
body:is([data-theme=dark],[data-theme=black]) #prog{background:#3a3a3aee;border:1px solid #fff8}
body.reading #view{padding-bottom:130px}`;
  const line = document.createElement('div'), fill = document.createElement('i');
  line.id = 'readLine'; line.append(fill); view.before(line);
  const box = document.createElement('div'), label = document.createElement('div'), slider = document.createElement('input');
  box.id = 'prog'; slider.type = 'range'; slider.min = 1; slider.step = 1; slider.setAttribute('aria-label', 'Go to page');
  box.append(label, slider); main.append(box);
  let dragging = false, frame = 0;
  function update() {
    frame = 0;
    const off = float.hidden || !cur || !cur.doc;
    line.hidden = box.hidden = off;
    if (off) return;
    const room = view.scrollHeight - view.clientHeight;
    const done = room > 0 ? Math.min(100, Math.max(0, Math.round(view.scrollTop / room * 100))) : 100;
    const total = cur.doc.numPages, page = Math.min(cur.page || 1, total);
    fill.style.width = done + '%';
    label.textContent = 'Page ' + page + ' of ' + total + ' (' + done + '%)';
    slider.max = total; if (!dragging) slider.value = page;
  }
  const soon = () => { if (!frame) frame = requestAnimationFrame(update); };
  view.addEventListener('scroll', soon, { passive: true });
  new MutationObserver(soon).observe(view, { childList: true, subtree: true });
  new MutationObserver(soon).observe(float, { attributes: true, attributeFilter: ['hidden'] });
  new ResizeObserver(soon).observe(view);
  slider.oninput = () => { move(+slider.value); soon(); };
  // Hidden until the zoom bar is pointed at or touched.
  let hide = 0, swallow = false;
  const hovering = () => matchMedia('(hover:hover)').matches && (float.matches(':hover') || box.matches(':hover'));
  const show = () => { clearTimeout(hide); box.classList.add('show'); float.classList.add('lit'); };
  const later = () => {
    clearTimeout(hide);
    hide = setTimeout(() => { if (dragging || hovering()) return; box.classList.remove('show'); float.classList.remove('lit'); }, 3000);
  };
  // On touch screens the first tap only reveals the controls.
  float.addEventListener('pointerdown', e => { swallow = e.pointerType !== 'mouse' && !box.classList.contains('show'); }, true);
  float.addEventListener('click', e => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  [float, box].forEach(part => {
    part.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(); });
    part.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') later(); });
    part.addEventListener('pointerdown', () => { show(); later(); });
    part.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) show(); });
    part.addEventListener('focusout', later);
  });
  box.addEventListener('pointerdown', () => dragging = true);
  const release = () => { dragging = false; if (box.classList.contains('show')) later(); };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  soon();
})();
// ---- Phones: a search icon that opens a search row below the toolbar. ----
(() => {
  const by = id => document.getElementById(id), phone = matchMedia('(max-width:600px)');
  const input = by('find'), prev = by('findPrev'), next = by('findGo'), msg = by('msg'), tools = by('tools');
  document.head.appendChild(document.createElement('style')).textContent = `
#findRow{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:6px 8px;background:var(--panel);border-bottom:1px solid var(--line);flex:none}
#findRow #find{flex:1;width:0;min-width:0;min-height:40px}
#findRow button{min-width:40px;height:40px;padding:0;border:0;background:none;flex:none}
#findCount{flex-basis:100%;padding:0 12px;font-size:12px;color:var(--mute)}#findCount:empty{display:none}
#findOpen{margin-left:auto;border:0;background:none;min-width:38px;display:flex;align-items:center;justify-content:center;flex:none}
#findOpen:not([hidden])~#star{margin-left:0}
body.counting #msg{display:none}
@media(max-width:600px){#tools #page{width:56px}}`;
  const open = document.createElement('button'), row = document.createElement('div'), shut = document.createElement('button'), count = document.createElement('div');
  open.id = 'findOpen'; open.title = 'Search this document'; open.setAttribute('aria-label', open.title); icon(open, 'results');
  row.id = 'findRow'; row.hidden = true; count.id = 'findCount'; count.setAttribute('role', 'status');
  shut.textContent = '✕'; shut.setAttribute('aria-label', 'Close search');
  tools.after(row); by('star').before(open);
  input.type = 'search'; input.enterKeyHint = 'search';
  const show = on => {
    row.hidden = !on; open.setAttribute('aria-expanded', on);
    if (!on) { count.textContent = ''; document.body.classList.remove('counting'); }
  };
  function arrange() {
    show(false);
    if (phone.matches) row.append(input, prev, next, shut, count);
    else by('star').before(input, prev, next);
    open.hidden = !phone.matches;
  }
  const clear = () => { input.value = ''; input.dispatchEvent(new Event('input')); show(false); };
  open.onclick = () => { if (row.hidden) { show(true); input.focus(); } else clear(); };
  shut.onclick = clear;
  // The match count appears inside the search row.
  new MutationObserver(() => {
    const found = !row.hidden && /^(Searching|Page \d+, match|No match)/.test(msg.textContent);
    count.textContent = found ? msg.textContent : '';
    document.body.classList.toggle('counting', found);
  }).observe(msg, { childList: true });
  // Another document: close the row.
  let last = '';
  new MutationObserver(() => {
    const id = cur ? cur.id : '';
    if (id !== last) { last = id; show(false); }
  }).observe(by('doc'), { childList: true });
  phone.addEventListener('change', arrange);
  arrange();
})();
