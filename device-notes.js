// Device Explorer only: highlights, comments and the faded zoom bar.
// Include after the page's main script: <script src="device-notes.js"></script>
document.head.appendChild(document.createElement('style')).textContent = `
.an{position:absolute;pointer-events:none;mix-blend-mode:multiply;border-radius:2px}
.c0{background:#fff7c2}.c1{background:#ffe45c}.c2{background:#b9ddff}.c3{background:#ffc2c2}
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
const NAMES = ['Low', 'Medium', 'High', 'Important'], view = $('view');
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
  const range = sel.getRangeAt(0), info = infoFor(cur), added = [];
  if (!view.contains(range.commonAncestorContainer)) return;
  pages.forEach(d => {
    const root = rootOf(d); if (!root || !range.intersectsNode(root)) return;
    const c = chars(root);
    const inside = c.at.map(([n, i]) => range.comparePoint(n, i) >= 0 && range.comparePoint(n, i + 1) <= 0);
    const from = inside.indexOf(true), to = inside.lastIndexOf(true); if (from < 0) return;
    const part = document.createRange(); part.setStart(c.at[from][0], c.at[from][1]); part.setEnd(c.at[to][0], c.at[to][1] + 1);
    added.push({ id: uid(), p: d.n, q: c.text.slice(from, to + 1), pre: c.text.slice(Math.max(0, from - 30), from),
      text: part.toString().replace(/\s+/g, ' '), c: 0, note: '', t: Date.now() });
  });
  if (!added.length) return;
  const key = records(info)[0] || uid(), r = db[key] || (db[key] = { ...info, items: [] });
  r.items.push(...added); r.dirty = true; save(); sel.removeAllRanges(); refresh(); soon();
  fingerprint(fileHere(info.id) || { id: info.id, name: info.n }).then(f => { if (f) { r.s = f.s; r.h = f.h; r.dirty = true; save(); soon(); } }, () => {});
}
let touch = false, down = false, wait = 0;
view.addEventListener('pointerdown', e => { down = true; touch = e.pointerType !== 'mouse'; });
addEventListener('pointerup', () => { if (down && !touch) setTimeout(highlightSelection, 10); down = false; });
addEventListener('pointercancel', () => down = false);
// On touch screens, wait until the selection handles stop moving.
document.addEventListener('selectionchange', () => { clearTimeout(wait); if (touch) wait = setTimeout(highlightSelection, 900); });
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
  'an:Copy': 'M9 9h11v11H9zM5 15H4V4h11v1',
  'an:Comment': 'M4 5h16v11H9l-5 4zM12 8v5M9.5 10.5h5',
  'an:Copy and highlight': 'M5 15H4V4h11v5M9 9h11v11H9zM12 17v-2l4-4 2 2-4 4zM12 17h6',
  'an:Remove highlight': 'M9 20h11M4 15l10-10 6 6-9 9H9zM9 10l6 6'
});
function menuFor(item, x, y) {
  close(); pop = el('div', document.body); pop.id = 'anPop';
  const a = el('div', pop), b = el('div', pop, 'col');
  const act = (label, fn) => {
    const s = el('button', a, 'anico'), key = 'an:' + label;
    s.title = label; s.setAttribute('aria-label', label); icon(s, key); s.onclick = fn;
  };
  // A highlight that carries a comment is kept, so the comment is not lost.
  act('Copy', () => { copy(item.text); close(); if (!item.note) change(item, { del: true }); });
  act('Comment', () => {
    pop.textContent = ''; const col = el('div', pop), t = el('textarea', col); t.value = item.note; t.setAttribute('aria-label', 'Comment');
    el('button', col, '', 'Save comment').onclick = () => { change(item, { note: t.value.trim() }); close(); };
    place(x, y); t.focus();
  });
  act('Copy and highlight', () => { copy(item.text); close(); });
  act('Remove highlight', () => { if (!item.note || confirm('This also removes the comment. Remove?')) change(item, { del: true }); close(); });
  [3, 2, 1, 0].forEach(c => {
    const s = el('button', b, 'c' + c, NAMES[c]); s.setAttribute('aria-pressed', item.c === c);
    s.onclick = () => { change(item, { c }); close(); };
  });
  place(x, y);
}
view.addEventListener('click', e => {
  if (!getSelection().isCollapsed) return;
  const hit = [...view.querySelectorAll('.an')].find(m => { const r = m.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
  if (hit) menuFor(hit.item, e.clientX, e.clientY);
});
document.addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target)) close(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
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
function list() {
  box.textContent = '';
  const tabs = el('div', box, 'antabs');
  [['hl', 'Highlights'], ['cm', 'Comments']].forEach(([k, label]) => el('button', tabs, tab === k ? 'on' : '', label).onclick = () => { tab = k; list(); });
  if (problem) el('div', box, 'note', problem);
  let any = false;
  Object.values(db).sort((a, b) => a.n.localeCompare(b.n)).forEach(r => {
    const items = r.items.filter(x => !x.del && (tab === 'hl' || x.note)).sort((a, b) => a.p - b.p); if (!items.length) return;
    any = true; el('div', box, 'anh', r.n);
    items.forEach(x => {
      const b = el('button', box, 'anitem c' + x.c); el('small', b, '', 'Page ' + x.p + ', ' + NAMES[x.c]); b.append(x.text);
      if (x.note) el('i', b, '', x.note);
      b.onclick = () => {
        const f = findPdf({ id: r.id, name: r.n, file: { n: r.n, s: r.s, h: r.h } });
        if (!f) return say('This PDF is not on this device.');
        goal = x.id; openDoc({ id: f.id, name: f.name, pdf: true }, { page: x.p }); repaintSoon();
      };
    });
  });
  if (!any) el('div', box, 'note', tab === 'hl' ? 'Select text in a PDF to highlight it.' : 'Tap a highlight and choose Comment.');
}
function refresh() { paintNotes(); if (!box.hidden) list(); }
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
${b} :is(aside .item.cur,#tabs .row.on,#modes .on,#menu .grid button.on,#menu .grid button.on .ic,#choose .on,.antabs .on){background:${sel};color:${ink}}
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
