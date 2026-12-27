// A bigger reader menu that fits the screen without scrolling, and pinning of its items to the toolbar.
// Include after device-notes.js: <script src="device-pins.js"></script>
(() => {
const menu = $('menu'), tools = $('tools');
document.head.appendChild(document.createElement('style')).textContent = `
#menu{width:340px;max-width:calc(100vw - 16px);max-height:none;overflow:visible;transform-origin:top right;padding:10px 12px}
#secs{display:block}.sec{display:flex;flex-direction:column;gap:4px;padding-bottom:6px}
#menu h3{text-transform:none;letter-spacing:0;font-size:12px;margin:4px 2px 0;min-height:22px}
#menu h3+.grid{margin:0}
#menu #pinEdit{position:absolute;top:6px;right:8px;z-index:1;min-width:32px;height:32px;padding:0 8px;display:flex;align-items:center;justify-content:center;border-radius:16px;font-weight:600}
#menu .grid button{position:relative}
#menu #fits{gap:2px}#menu #fits button{padding:7px 0;gap:3px;font-size:11px;border-radius:8px}
#menu #flow_all{order:1}#menu #flow_clean{order:2}#menu #flow_smart{order:3}
#menu .seg{display:flex;gap:2px;padding:2px;background:var(--bg);border-radius:10px}
#menu .seg button{flex:1;flex-direction:row;justify-content:center;padding:7px 2px;border-radius:8px;font-size:12px;background:none}
#menu .seg .ic{display:none}#menu .seg button.on{background:var(--panel);box-shadow:0 1px 3px #0003;font-weight:600}
#menu #themes{display:flex;justify-content:space-between}
#menu #themes button{padding:3px;border-radius:50%;background:none}#menu #themes button>span:last-child{display:none}
#menu #themes .sw{width:32px;height:32px}#menu #themes button.on .sw{box-shadow:0 0 0 2px var(--panel),0 0 0 4px #1668a8}
.sec.doc{border-top:1px solid var(--line);padding:4px 0 0}.sec.doc h3{display:none}
#menu .sec.doc .grid{display:flex;flex-direction:column;gap:0}
#menu .sec.doc button{flex-direction:row;justify-content:flex-start;gap:12px;padding:8px;font-size:13px;border-radius:8px}
#menu #mark,#menu #close{display:none}
#menu #fits button.on,#menu #fits button.on .ic,#menu .sec.doc button.on{background:var(--bg)}
#menu.pinning .grid button{outline:1px dashed var(--mute);outline-offset:-2px}
#menu.pinning .grid button[data-pinned]::after{content:'★';position:absolute;top:0;right:2px;font-size:12px}
@media(max-width:600px){#menu{position:fixed;left:0;right:0;top:auto;bottom:0;width:100%;max-width:none;max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding-bottom:calc(20px + env(safe-area-inset-bottom,0px))}
#menu .sec.doc button{padding:11px 8px}}
#tools #more{font-size:26px;font-weight:700;line-height:1;min-width:38px;height:38px;padding:0;color:var(--ink)}
#pinBar{display:flex;align-items:center;gap:2px}
#pinBar.row{flex-wrap:wrap;padding:2px 6px;background:var(--panel);border-bottom:1px solid var(--line);flex:none}
#pinBar.inline{margin-left:auto;min-width:0;overflow-x:auto}#pinBar.inline:not([hidden])~#star{margin-left:0}
#pinBar button{display:flex;align-items:center;justify-content:center;flex:none;width:38px;height:38px;padding:0;border:0;background:none;border-radius:10px}
#pinBar button:hover{background:var(--bg)}#pinBar i{flex:none;width:1px;height:22px;margin:0 6px;background:var(--line)}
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
// Single page is pinned once too, including for readers who already have pins.
if (!load('readerPinSingle', false)) {
  pins = [...new Set([...pins, 'fit_single'])];
  keepLocal('readerPins', pins); keepLocal('readerPinSingle', true);
}
const bar = document.createElement('div'); bar.id = 'pinBar';
function sync() {
  bar.querySelectorAll('button').forEach(c => {
    const o = c.source;
    c.hidden = o.hidden || getComputedStyle(o).display === 'none';
    c.disabled = o.disabled;
    const name = o.lastElementChild.textContent;
    c.title = o.title || name; c.setAttribute('aria-label', name);
    if (o.matches('[data-fit],[data-align],[data-theme],#offline,#flow_off')) c.setAttribute('aria-pressed', o.classList.contains('on'));
  });
  let seen = false;
  [...bar.children].forEach(c => {
    if (c.tagName === 'I') { c.hidden = !seen; seen = false; }
    else if (!c.hidden) seen = true;
  });
}
// A divider shows only after a section with something visible in it.
// Wide screens keep pins in the toolbar; narrow ones get a row below it.
function place() {
  bar.hidden = tools.hidden || !pins.length;
  if (tools.hidden) return;
  // Try the toolbar first. If everything does not fit on one line, the pins get a row of their own.
  bar.className = 'inline'; $('star').before(bar);
  const fits = [tools, $('pdfTools')].every(e => e.scrollWidth <= e.clientWidth + 1);
  if (!fits) { bar.className = 'row'; tools.after(bar); }
}
function build() {
  bar.textContent = '';
  items().forEach(b => b.toggleAttribute('data-pinned', pins.includes(keyOf(b))));
  // Pins follow the menu's order, with a divider after each section.
  let section = null;
  items().filter(o => pins.includes(keyOf(o))).forEach(o => {
    const next = o.closest('.sec');
    if (section && next !== section) el('i', bar);
    section = next;
    const c = el('button', bar); c.type = 'button'; c.source = o;
    c.append(o.querySelector('svg, .sw').cloneNode(true));
    c.onclick = () => o.click();
  });
  if (section) el('i', bar);
  sync(); place();
}
function setPinning(on) {
  pinning = on; menu.classList.toggle('pinning', on); edit.setAttribute('aria-pressed', on);
  edit.title = on ? 'Finish pinning' : 'Pin to toolbar'; edit.setAttribute('aria-label', edit.title);
  if (on) edit.textContent = 'Done: tap items to pin';
  else { edit.textContent = ''; ICONS.pin = 'M9 3h6l-1 7 4 4H6l4-4zM12 14v7'; icon(edit, 'pin'); }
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
// A short screen shrinks the panel; phones show it as a sheet from the bottom.
function fit() {
  if (menu.hidden) return;
  menu.style.transform = '';
  if (matchMedia('(max-width:600px)').matches) return;
  const room = innerHeight - menu.getBoundingClientRect().top - 12;
  const scale = Math.min(1, room / menu.offsetHeight);
  if (scale < 1) menu.style.transform = 'scale(' + scale + ')';
}
new MutationObserver(() => { if (menu.hidden) setPinning(false); else fit(); }).observe(menu, { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(sync).observe(secs, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'disabled', 'title'] });
new MutationObserver(place).observe(tools, { attributes: true, attributeFilter: ['hidden'] });
new ResizeObserver(() => requestAnimationFrame(place)).observe(tools);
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
// Short names in the panel; the full name stays as the tooltip.
const rename = (id, short, full) => { $(id).querySelector('span').textContent = short; $(id).title = full; };
rename('fit_actual', '1:1', 'Actual size'); rename('fit_width', 'Width', 'Fit width'); rename('fit_page', 'Page', 'Fit page');
rename('fit_single', 'Single', 'Single page'); rename('fit_visible', 'Visible', 'Fit visible'); rename('align_left', 'Left', 'Align left');
$('fits').append($('fit_actual'));
$('themes').querySelectorAll('button').forEach(b => b.title = b.lastElementChild.textContent);
const off = document.createElement('button');
off.id = 'flow_off'; off.type = 'button'; el('span', off, '', 'Off'); icon(off, 'page'); off.title = 'Reflow off';
off.onclick = () => { if (cur && isFlow(cur.mode)) setView('width'); };
$('flow_all').before(off);
$('flow_all').parentNode.className = 'grid seg'; $('align_left').parentNode.className = 'grid seg';
$('chapters').closest('.sec').classList.add('doc');
const drawSingle = draw;
draw = function () { off.classList.toggle('on', !!cur && !isFlow(cur.mode)); return drawSingle(); };
setPinning(false); build();
})();
