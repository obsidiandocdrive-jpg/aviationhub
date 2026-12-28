// ---- Page-aware bookmarks and notes: filled star, and the left bar follows the page. ----
(() => {
  el('style', document.head, '', '#star.filled{color:#e8a100}#star.filled svg{fill:currentColor}' +
    'aside .row.onpage,#marks .row.bmk.onpage{background:rgba(255,190,0,.22)}');
  const here = () => !cur || !cur.pdf ? [] : bm.filter(x => {
    const f = findPdf(x); return (f ? f.id : x.id) === cur.id && x.page === cur.page;
  }).sort((a, b) => (a.y || 0) - (b.y || 0));
  const add = $('mark').onclick;
  $('star').onclick = $('mark').onclick = () => {
    const list = here(); if (!list.length) return add();
    const r = ($('star').offsetParent ? $('star') : $('view')).getBoundingClientRect(), doc = cur;
    openPopup(r.left, r.top + Math.min(r.height, 40), () => [
      ...list.map(x => [x.label, () => openDoc({ id: doc.id, name: doc.name, pdf: true }, x)]),
      ['Add another', add]
    ]);
  };
  const seen = {};
  function follow(rows) {
    let first = null;
    document.querySelectorAll(rows).forEach(row => {
      const on = !!cur && row.dataset.pdf === String(cur.id) && +row.dataset.page === cur.page;
      row.classList.toggle('onpage', on);
      if (on && !first && row.offsetParent) first = row;
    });
    const key = first ? cur.id + '|' + cur.page : '';
    if (key === seen[rows]) return;   // scroll once for each page, so you can still browse the list
    seen[rows] = key;
    if (!first) return;
    let box = first.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (box) box.scrollTop += first.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3;
  }
  setInterval(() => {
    const on = here().length > 0;
    $('star').classList.toggle('filled', on);
    $('star').title = on ? 'Bookmarks on this page' : 'Bookmark this page';
    follow('#marks .row.bmk'); follow('.row.nrow');
  }, 300);
})();
// iPad portrait: keep the reader toolbar on one line.
document.head.appendChild(document.createElement('style')).textContent = `
@media(min-width:601px) and (max-width:999px){
html body #tools #findWrap{min-width:150px}
html body #tools #findWrap:has(#find:placeholder-shown)~#findPrev,html body #tools #findWrap:has(#find:placeholder-shown)~#findGo{display:none}
html body #tools:has(#find:not(:placeholder-shown)) #pinBar.inline{display:none}
}`;
