// Device Explorer: page slider, progress line and zoom buttons in the ⋮ menu, as in Aviation Library.
// Load after device-notes.js, device-pins.js and device-ocr.js.

// ---- Reading progress: line under the toolbar and page slider. ----
(() => {
  if ($('prog')) return;   // already added elsewhere
  const view = $('view'), float = $('float'), main = view.parentNode;
  el('style', document.head, '', `
#total{display:inline!important;font-size:12px}
#readLine{flex:none;height:3px;background:var(--line)}#readLine i{display:block;height:100%;width:0;background:#0b57d0}
body:is([data-theme=dark],[data-theme=black]) #readLine i{background:#8ab4f8}
#prog input{display:block;width:100%;height:24px;margin:0;padding:0;border:0;background:none;cursor:pointer;touch-action:none}
#prog{text-align:center;font-size:12px;font-variant-numeric:tabular-nums}`);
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
  box.addEventListener('pointerdown', () => dragging = true);
  const release = () => { dragging = false; };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  soon();
})();

// ---- Page slider and zoom buttons live in the ⋮ menu, not over the page. ----
(() => {
  if ($('nav')) return;
  const nav = el('div', $('menu')); nav.id = 'nav';
  nav.append($('prog'), $('float'));
  // Keep the menu open, so zoom and page buttons can be tapped again.
  nav.addEventListener('click', e => e.stopPropagation());
  el('style', document.head, '', `
#nav{display:flex;flex-direction:column;gap:4px;border-top:1px solid var(--line);padding-top:8px}
#menu #prog{position:static;transform:none;width:auto;padding:0 4px;border:0;background:none;color:inherit;opacity:1;visibility:visible}
#menu #prog input{accent-color:#0b57d0}
#menu #float,#menu #float.idle{position:static;transform:none;justify-content:space-between;padding:0;border:0;background:none;box-shadow:none;opacity:1}
#menu #float button{flex:none;color:inherit;justify-content:center}
#menu #float button:hover{background:#8883}
#menu #float i{background:var(--line)}
body.reading #view{padding-bottom:6px}`);
})();

// ---- Menu button: three equal bars, the same as Aviation Library. ----
(() => {
  ICONS.dots = 'M4 6h16M4 12h16M4 18h16';
  $('more').textContent = ''; icon($('more'), 'dots');
  el('style', document.head, '', `
#tools>button,#tools #pdfTools>button,#tools #more{width:38px;min-width:38px;height:38px;min-height:38px;padding:0;display:flex;align-items:center;justify-content:center;flex:none}
#tools #more .ic{width:20px;height:20px;stroke-width:2}`);
})();

// ---- Left toolbar: flat page chip and one search field with the match count inside. ----
(() => {
  const page = $('page'), total = $('total'), msg = $('msg'), find = $('find');
  const make = (tag, id) => { const e = document.createElement(tag); if (id) e.id = id; return e; };
  const box = make('span', 'pageBox'), wrap = make('span', 'findWrap'), count = make('span', 'hitCount');
  count.setAttribute('role', 'status');
  page.before(box); box.append(page, total);
  const sep = () => { const i = make('i'); i.className = 'sep'; return i; };
  box.before(sep()); box.after(sep());
  // The search field is moved between rows on phones, so wrap it again after each move.
  const x = make('button', 'findX');
  x.type = 'button'; x.textContent = '✕'; x.title = 'Clear search'; x.setAttribute('aria-label', x.title);
  x.onclick = () => { find.value = ''; find.dispatchEvent(new Event('input')); find.focus(); };
  const hold = () => { find.before(wrap); wrap.append(find, count, x); };
  hold(); matchMedia('(max-width:600px)').addEventListener('change', () => setTimeout(hold));
  const native = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const fit = () => { page.style.width = 'calc(' + Math.max(1, native.get.call(page).length) + 'ch + 8px)'; };   // the spare 8px keeps the last digit whole
  Object.defineProperty(page, 'value', { configurable: true, get: () => native.get.call(page), set: v => { native.set.call(page, v); fit(); } });
  page.addEventListener('input', fit); fit();
  ICONS.up = 'M6 15l6-6 6 6'; ICONS.down = 'M6 9l6 6 6-6';
  [['findPrev', 'up'], ['findGo', 'down']].forEach(([id, n]) => { $(id).textContent = ''; icon($(id), n); });
  // Every toolbar button gets a drawn icon of the same size, not a text character.
  ICONS.x = 'M5 5l14 14M19 5L5 19'; ICONS.bars = 'M4 6h16M4 12h16M4 18h16';
  ICONS.star = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z';
  const draw1 = (b, n) => { if (b) { b.textContent = ''; icon(b, n); } };
  draw1($('peek'), 'bars'); draw1($('star'), 'star'); draw1($('shut'), 'x'); draw1(x, 'x');
  draw1(document.querySelector('#findRow button[aria-label="Close search"]'), 'x');
  const slash = () => { if (total.textContent.startsWith('of ')) total.textContent = '/ ' + total.textContent.slice(3); };
  new MutationObserver(slash).observe(total, { childList: true }); slash();
  // The reader reports matches page by page; add them up so the count covers the whole PDF.
  const tallies = new WeakMap();
  let asked = 0;
  const perPage = (t, word) => {
    const doc = t.doc;
    let c = tallies.get(doc);
    if (!c || c.word !== word) {
      c = { word, pages: (async () => {
        const all = [];
        for (let n = 1; n <= doc.numPages; n++) all.push((await matches(t, n, word)).length);
        return all;
      })() };
      tallies.set(doc, c);
      c.pages.catch(() => tallies.delete(doc));
    }
    return c.pages;
  };
  const put = text => { count.textContent = text; document.body.classList.toggle('showhit', !!text); };
  const show = () => {
    const s = msg.textContent, mine = ++asked;
    if (!/^Page \d+, match \d+ of \d+/.test(s)) return put(/^Searching…/.test(s) ? 'Searching…' : /^No match/.test(s) ? 'No match' : '');
    const t = cur, hit = t && t.hit;
    if (!hit || !t.doc) return put('');
    put('Counting…');
    perPage(t, t.word).then(all => {
      if (mine !== asked) return;
      const before = all.slice(0, hit.page - 1).reduce((a, b) => a + b, 0);
      put('Match ' + (before + hit.k + 1) + ' of ' + all.reduce((a, b) => a + b, 0));
    }, () => { if (mine === asked) put(''); });
  };
  new MutationObserver(show).observe(msg, { childList: true }); show();
  el('style', document.head, '', `
#tools .sep{flex:none;width:1px;height:22px;margin:0 6px;background:var(--line)}
#tools{padding:7px 12px;gap:10px}
#tools #pageBox{display:flex;align-items:center;justify-content:center;gap:.5ch;flex:none;min-width:96px;height:38px;padding:0 12px;border-radius:10px;background:var(--bg);font-size:14px;font-weight:500;color:var(--ink);font-variant-numeric:tabular-nums}
#tools #pageBox:focus-within{box-shadow:inset 0 0 0 2px #0b57d0}
#tools #pageBox #page{min-width:1ch;min-height:0;height:32px;padding:0;border:0;border-radius:0;outline:0;background:none;text-align:center;font:inherit;color:inherit;box-sizing:content-box;appearance:textfield;-moz-appearance:textfield}
#tools #pageBox #page::-webkit-inner-spin-button{-webkit-appearance:none}
#tools #pageBox #total{display:inline!important;white-space:nowrap;font:inherit;color:inherit}
#findWrap{display:flex;align-items:center;flex:0 1 340px;min-width:0;height:38px;padding-right:4px;border-radius:10px;background:var(--bg)}
#findWrap:focus-within{box-shadow:inset 0 0 0 2px #1f3a5f}
#findRow #findWrap{flex:1;height:40px}
#tools #findWrap #find,#findRow #findWrap #find{flex:1;width:0;min-width:0;height:100%;min-height:0;padding:0 8px 0 12px;border:0;outline:0;border-radius:10px;background:transparent!important}
#hitCount{flex:none;white-space:nowrap;font-size:12px;color:var(--mute)}#hitCount:empty{display:none}
#findCount,body.showhit #msg,body.showhit #act,body.showhit #actpan{display:none!important}
#findRow>button{display:flex;align-items:center;justify-content:center}
#tools button .ic,#findRow button .ic,#tools #more .ic{width:20px;height:20px;padding:0;stroke-width:2;color:var(--mute)}
#tools #findWrap #findX .ic,#findRow #findWrap #findX .ic{width:16px;height:16px}
#pinBar .sw{width:22px;height:22px}
#find::-webkit-search-cancel-button{display:none}
#tools #findWrap #findX,#findRow #findWrap #findX{display:flex;align-items:center;justify-content:center;flex:none;width:30px;min-width:30px;height:30px;min-height:0;margin-left:4px;padding:0;border:0;border-radius:50%;background:none;color:var(--mute)}
#findWrap #findX:hover{background:#8883}
#findWrap #find:placeholder-shown~#findX{visibility:hidden}
@media(min-width:1000px){
#tools .sep{display:none}
#tools #pdfTools{gap:10px}
#tools #pageBox{margin-left:max(16px,calc(50% - 265px))}
#pinBar.inline{gap:8px}#pinBar i{margin:0 8px}}
@media(max-width:999px){#tools .sep{display:none}}
#pinBar.row{justify-content:center;gap:12px;padding:4px 8px}
#pinBar.row>i:last-child{display:none}`);
})();
