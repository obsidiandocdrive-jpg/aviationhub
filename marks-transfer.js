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
  const draw = (into, n) => {
    const shut = !filterWords().length && !openSubs.has(prefix + n);
    const flip = () => { shut ? openSubs.add(prefix + n) : openSubs.delete(prefix + n); o.redraw(); };
    if (bare(n)) {
      o.row(into, ids.get(n), () => move(ids.get(n)));
      if (!kids(n).length) return;
      const row = into.lastChild, t = el('button', row, '', shut ? '▸' : '▾');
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
      kids(n).forEach(k => draw(sub, k));
    }
  };
  kids('').forEach(n => draw(body, n));
  return head;
};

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
