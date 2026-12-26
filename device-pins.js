// A bigger reader menu that fits the screen without scrolling, and pinning of its items to the toolbar.
// Include after device-notes.js: <script src="device-pins.js"></script>
(() => {
const menu = $('menu'), tools = $('tools');
document.head.appendChild(document.createElement('style')).textContent = `
#menu{max-width:none;max-height:none;overflow:visible;transform-origin:top right;padding:12px}
#secs{column-gap:16px}.sec{break-inside:avoid;display:flex;flex-direction:column;gap:4px;padding-bottom:8px}
#menu .grid button{position:relative;padding:12px 2px;font-size:12px}
#menu .grid .ic{width:24px;height:24px}
#menu #pinEdit{text-align:center;padding:9px;border-radius:10px;background:var(--bg);font-weight:600}
#menu.pinning .grid button{outline:1px dashed var(--mute);outline-offset:-2px}
#menu.pinning .grid button[data-pinned]::after{content:'★';position:absolute;top:2px;right:6px;font-size:14px}
@media(max-width:600px),(max-height:700px){
#menu{padding:8px}#menu .grid,#menu .grid.three,#menu #themes{grid-template-columns:repeat(4,1fr)}
#menu .grid.two{grid-template-columns:repeat(2,1fr)}
#menu .grid button{padding:6px 2px;gap:3px;font-size:11px}#menu .grid .ic{width:20px;height:20px}
#menu #themes .sw{width:28px;height:28px}.sec{padding-bottom:2px}}
#pinBar{display:flex;align-items:center;gap:2px}
#pinBar.row{flex-wrap:wrap;padding:2px 6px;background:var(--panel);border-bottom:1px solid var(--line);flex:none}
#pinBar.inline{margin-left:auto;min-width:0;overflow-x:auto}#pinBar.inline:not([hidden])~#star{margin-left:0}
#pinBar button{display:flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;padding:0;border:0;background:none;border-radius:10px}
#pinBar button:hover{background:var(--bg)}#pinBar button[aria-pressed=true]{background:#1668a840}
#pinBar button:disabled{opacity:.4}
#pinBar .sw{width:24px;height:24px;border-radius:50%;border:1px solid #9aa7b1;display:flex;align-items:center;justify-content:center;font:600 11px system-ui}`;
// Group each heading with its buttons, so sections can sit side by side.
const secs = document.createElement('div'); secs.id = 'secs';
let sec = null;
[...menu.children].forEach(c => {
  if (c.tagName === 'H3') { sec = el('div', secs, 'sec'); }
  if (sec) sec.append(c);
});
const edit = document.createElement('button'); edit.id = 'pinEdit'; edit.type = 'button';
menu.append(edit, secs);
const keyOf = b => b.id || 'theme:' + b.dataset.theme;
const items = () => [...menu.querySelectorAll('.grid button')];
let pins = load('readerPins', []), pinning = false;
// Add the standard pins once; later changes by the reader are kept.
if (!load('readerPinDefaults', false)) {
  pins = [...new Set(['flow_smart', 'fit_page', 'theme:light', 'theme:dark', ...pins])];
  keepLocal('readerPins', pins); keepLocal('readerPinDefaults', true);
}
const bar = document.createElement('div'); bar.id = 'pinBar';
function sync() {
  [...bar.children].forEach(c => {
    const o = c.source;
    c.hidden = o.hidden || getComputedStyle(o).display === 'none';
    c.disabled = o.disabled;
    const name = o.lastElementChild.textContent;
    c.title = o.title || name; c.setAttribute('aria-label', name);
    if (o.matches('[data-fit],[data-align],[data-theme],#offline')) c.setAttribute('aria-pressed', o.classList.contains('on'));
  });
}
// Wide screens keep pins in the toolbar; narrow ones get a row below it.
function place() {
  bar.hidden = tools.hidden || !pins.length;
  if (tools.hidden) return;
  const wide = tools.clientWidth >= 700;
  bar.className = wide ? 'inline' : 'row';
  if (wide) { if (bar.parentNode !== tools) $('star').before(bar); }
  else if (bar.previousElementSibling !== tools) tools.after(bar);
}
function build() {
  bar.textContent = '';
  items().forEach(b => b.toggleAttribute('data-pinned', pins.includes(keyOf(b))));
  pins.forEach(key => {
    const o = items().find(b => keyOf(b) === key); if (!o) return;
    const c = el('button', bar); c.type = 'button'; c.source = o;
    c.append(o.querySelector('svg, .sw').cloneNode(true));
    c.onclick = () => o.click();
  });
  sync(); place();
}
function setPinning(on) {
  pinning = on; menu.classList.toggle('pinning', on); edit.setAttribute('aria-pressed', on);
  edit.textContent = on ? 'Done (tap an item to pin or unpin it)' : 'Pin to toolbar';
}
edit.onclick = e => { e.stopPropagation(); setPinning(!pinning); fit(); };
// While pinning, a tap chooses the item instead of running it.
menu.addEventListener('click', e => {
  const b = pinning && e.target.closest('.grid button'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const key = keyOf(b);
  pins = pins.includes(key) ? pins.filter(k => k !== key) : [...pins, key];
  keepLocal('readerPins', pins); build(); fit();
}, true);
// Choose the number of columns that needs the least shrinking, then shrink only if still needed.
function fit() {
  if (menu.hidden) return;
  menu.style.transform = '';
  const vw = document.documentElement.clientWidth;
  const room = innerHeight - menu.getBoundingClientRect().top - 12;
  const most = Math.max(1, Math.floor((vw - 16) / 280));
  let best = null;
  [2, 1, 3].filter(n => n <= most).forEach(n => {
    const width = Math.min(n === 1 ? 360 : n * 310, vw - 16);
    menu.style.width = width + 'px'; secs.style.columnCount = n;
    const scale = Math.min(1, room / menu.offsetHeight);
    if (!best || scale > best.scale + .01) best = { n, width, scale };
  });
  menu.style.width = best.width + 'px'; secs.style.columnCount = best.n;
  if (best.scale < 1) menu.style.transform = 'scale(' + best.scale + ')';
}
new MutationObserver(() => { if (menu.hidden) setPinning(false); else fit(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(sync).observe(secs, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'disabled', 'title'] });
new MutationObserver(place).observe(tools, { attributes: true, attributeFilter: ['hidden'] });
new ResizeObserver(place).observe(tools);
addEventListener('resize', fit);
// Single page shows one page at a time: each swipe, wheel step or arrow moves one whole page.
const view = $('view');
document.head.appendChild(document.createElement('style')).textContent = `
#view.onepage{scroll-snap-type:y mandatory;padding:6px!important}
#view.onepage .pg{margin-top:0;margin-bottom:0;scroll-snap-align:center;scroll-snap-stop:always}`;
const one = () => view.classList.contains('onepage');
// The space around a page fills the screen, so its neighbours stay out of sight.
const spacing = new ResizeObserver(list => {
  if (!one()) return;
  list.forEach(({ target: d }) => {
    const spare = Math.max(12, view.clientHeight - d.offsetHeight), edge = Math.max(0, spare / 2 - 6) + 'px';
    d.style.marginTop = d.previousElementSibling ? '0px' : edge;
    d.style.marginBottom = d.nextElementSibling ? spare + 'px' : edge;
  });
  const d = cur && pages[cur.top - 1];
  if (d) d.scrollIntoView({ block: 'center' });
});
new MutationObserver(list => {
  if (!view.querySelector('.pg')) spacing.disconnect();
  list.forEach(m => m.addedNodes.forEach(n => { if (one() && n.classList && n.classList.contains('pg')) spacing.observe(n); }));
}).observe(view, { childList: true });
const drawBefore = draw, trackBefore = track;
draw = function () {
  spacing.disconnect();
  view.classList.toggle('onepage', !!cur && cur.mode === 'single');
  return drawBefore();
};
// The current page is the one in the middle of the screen.
track = function (t) {
  trackBefore(t);
  const usual = view.onscroll;
  view.onscroll = () => {
    usual();
    if (!one()) return;
    const middle = view.scrollTop + view.clientHeight / 2;
    let n = pages.findIndex(d => d.offsetTop + d.offsetHeight + (parseFloat(d.style.marginBottom) || 0) / 2 > middle);
    if (n < 0) n = pages.length - 1;
    t.page = t.top = n + 1; t.y = 0;
    $('page').value = t.page; arrows();
  };
};
// Single page sits beside Fit page, which keeps its continuous scrolling.
const single = document.createElement('button');
single.id = 'fit_single'; single.type = 'button'; single.dataset.fit = 'single';
el('span', single, '', 'Single page');
ICONS.single = 'M6 4h12v16H6zM2 7v10M22 7v10'; icon(single, 'single');
single.onclick = () => setView('single');
$('fit_page').after(single);
document.head.appendChild(document.createElement('style')).textContent = '#menu #fits{grid-template-columns:repeat(5,1fr)}';
// It is sized like Fit page.
const widthBefore = pageWidth;
pageWidth = (t, size) => widthBefore(t.mode === 'single' ? { ...t, mode: 'page' } : t, size);
let tall = view.clientHeight, again = 0;
new ResizeObserver(() => {
  clearTimeout(again);
  again = setTimeout(() => {
    if (cur && cur.mode === 'single' && Math.abs(view.clientHeight - tall) > 40) draw();
    tall = view.clientHeight;
  }, 250);
}).observe(view);
setPinning(false); build();
})();
