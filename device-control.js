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

// ---- Page box shows "11 / 56"; "Match X of Y" sits beside it; no empty status bar. ----
(() => {
  const page = $('page'), total = $('total'), msg = $('msg'), box = document.createElement('span'), count = document.createElement('span');
  box.id = 'pageBox'; count.id = 'hitCount'; count.setAttribute('role', 'status');
  page.before(box); box.append(page, total); box.after(count);
  const slash = () => { if (total.textContent.startsWith('of ')) total.textContent = '/ ' + total.textContent.slice(3); };
  new MutationObserver(slash).observe(total, { childList: true }); slash();
  const show = () => {
    const t = msg.textContent, m = /^Page \d+, match (\d+) of (\d+)/.exec(t);
    const text = m ? 'Match ' + m[1] + ' of ' + m[2] : /^Searching…/.test(t) ? 'Searching…' : /^No match/.test(t) ? 'No match' : '';
    count.textContent = text;
    document.body.classList.toggle('showhit', !!text);
  };
  new MutationObserver(show).observe(msg, { childList: true }); show();
  el('style', document.head, '', `
#tools #pageBox{display:flex;align-items:center;flex:none;height:36px;padding-right:8px;border:1px solid var(--line);border-radius:8px;background:var(--panel)}
#tools #pageBox #page{width:5ch;min-width:0;min-height:0;height:32px;padding:0 3px;border:0;background:none;text-align:right;appearance:textfield;-moz-appearance:textfield}
#tools #pageBox #page::-webkit-inner-spin-button{-webkit-appearance:none}
#tools #pageBox #total{display:inline!important;white-space:nowrap;font-size:13px}
#hitCount{white-space:nowrap;font-size:12px;color:var(--mute);margin-left:2px}#hitCount:empty{display:none}
#findCount,body.showhit #msg,body.showhit #act,body.showhit #actpan{display:none!important}
@media(max-width:420px){#tools>button,#tools #pdfTools>button,#tools #more{width:32px;min-width:32px}#hitCount{font-size:11px}}`);
})();
