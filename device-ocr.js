// OCR for scanned pages: Google Drive when online, Tesseract in the browser otherwise.
(() => {
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const forced = new Set(), active = new Set(), seen = new WeakSet();
  const viaSync = typeof remote === 'function';   // Device Explorer; the library calls its script directly
  let chain = Promise.resolve(), worker = null;
  const account = (name, arg) => viaSync ? connect().then(() => remote(name, arg)) : call(name, arg, 120000);
  const done = new Set(load('ocrDone', [])), hashes = load('ocrIds', {});
  async function scanned(doc, n) {
    const p = await doc.getPage(n);
    if ((await p.getTextContent()).items.map(i => i.str).join('').replace(/\s/g, '').length < 40) return true;
    // A scan with a hidden text layer: pictures cover most of the page.
    const { fnArray, argsArray } = await p.getOperatorList(), O = pdfjsLib.OPS, stack = [];
    const images = [O.paintImageXObject, O.paintInlineImageXObject, O.paintImageMaskXObject, O.paintJpegXObject];
    const det = m => Math.abs(m[0] * m[3] - m[1] * m[2]);
    let scale = 1, area = 0;
    fnArray.forEach((fn, i) => {
      const a = argsArray[i];
      if (fn === O.save) stack.push(scale);
      else if (fn === O.restore) scale = stack.pop() || 1;
      else if (fn === O.transform) scale *= det(a);
      else if (fn === O.paintFormXObjectBegin) { stack.push(scale); if (a[0]) scale *= det(a[0]); }
      else if (fn === O.paintFormXObjectEnd) scale = stack.pop() || 1;
      else if (images.includes(fn)) area += scale;
    });
    const [x0, y0, x1, y1] = p.view;
    return area > .5 * (x1 - x0) * (y1 - y0);
  }
  const hasOcr = id => done.has(hashes[id]) || done.has((byId.get(id) || {}).md5);
  const markDone = h => { done.add(h); keepLocal('ocrDone', [...done]); };
  // Which files already have OCR in Drive, from any device.
  setTimeout(() => account('listOcr').then(list => list.forEach(markDone), () => {}), 4000);

  async function picture(doc, n) {
    const p = await doc.getPage(n), one = p.getViewport({ scale: 1 });
    const vp = p.getViewport({ scale: Math.min(1800 / one.width, Math.sqrt(6e6 / (one.width * one.height))) });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    return c;
  }
  async function inBrowser(canvas) {
    if (!window.Tesseract) await new Promise((ok, no) => {
      const s = el('script', document.head); s.onload = ok;
      s.onerror = () => { s.remove(); no(new Error('The offline OCR engine is not stored on this device.')); };
      s.src = TESS;
    });
    if (!worker) worker = await Tesseract.createWorker('eng+hin');
    return (await worker.recognize(canvas)).data.text.trim();
  }
  async function read(doc, n) {
    const c = await picture(doc, n);
    if (navigator.onLine) try {
      return { text: await account('driveOcr', c.toDataURL('image/jpeg', .85).split(',')[1]), by: 'drive' };
    } catch (e) {}
    return { text: await inBrowser(c), by: 'browser' };
  }
  const repaintFlow = t => { flowKept.delete(t.doc); if (cur === t && isFlow(t.mode)) draw(); };

  async function run(t, doc) {
    const force = forced.delete(t.id);
    if (t.doc !== doc) return;
    const list = [];
    for (let n = 1; n <= doc.numPages; n++) if (await scanned(doc, n)) list.push(n);
    if (!list.length) {
      if (!force) return;
      for (let n = 1; n <= doc.numPages; n++) list.push(n);   // asked for, so every page
    }
    const bytes = await doc.getData();
    const h = SparkMD5.ArrayBuffer.hash(bytes.slice().buffer), key = 'ocr_' + h;
    const kept = await store(key) || { h, pages: {} };
    if (navigator.onLine) try {
      const shared = await account('getOcr', h);
      if (shared) for (const n in shared.pages)
        if (!kept.pages[n] || shared.pages[n].by === 'drive') kept.pages[n] = shared.pages[n];
    } catch (e) {}
    hashes[t.id] = h; keepLocal('ocrIds', hashes);
    t.ocr = kept; repaintFlow(t);
    const complete = () => list.every(n => kept.pages[n]);
    // Results saved before the tick existed are reported once.
    if (complete() && !done.has(h)) kept.dirty = true;
    const todo = list.filter(n => force || !kept.pages[n] || (navigator.onLine && kept.pages[n].by === 'browser'));
    todo.sort((a, b) => (a < t.page) - (b < t.page) || a - b);   // start with the page being read
    const line = el('div', $('jobs'));
    const upload = async () => {
      if (!kept.dirty || !navigator.onLine) return;
      try { await account('saveOcr', { h, pages: kept.pages, complete: complete() }); kept.dirty = false; await store(key, kept); } catch (e) {}
    };
    try {
      let done = 0;
      for (const n of todo) {
        if (t.doc !== doc) break;
        line.textContent = 'OCR ' + t.name + ': page ' + ++done + ' of ' + todo.length + '…';
        kept.pages[n] = await read(doc, n); kept.dirty = true;
        await store(key, kept);
        if (n === t.page) repaintFlow(t);
        if (done % 5 === 0) await upload();
      }
      await upload();
      if (complete()) markDone(h);
      if (t.doc !== doc) return;
      if (todo.length) { repaintFlow(t); say(kept.dirty ? 'OCR kept on this device, not yet in Drive.' : 'OCR saved in Drive.'); }
      // Make the text searchable.
      const f = byId.get(t.id) || device.files.find(f => f.id === t.id);
      if (f) {
        const pages = [];
        for (let n = 1; n <= doc.numPages; n++) pages.push(kept.pages[n] ? kept.pages[n].text.replace(/\s+/g, ' ')
          : (await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join(' '));
        await store('txt_' + t.id, { stamp: (!viaSync && stamps[t.id]) || f.modified || 0, pages }); texts.delete(t.id);
      }
    } finally { line.remove(); }
  }
  function start(t) {
    const doc = t.doc; seen.add(doc);
    if (active.has(doc) && !forced.has(t.id)) return;
    active.add(doc);
    chain = chain.then(() => run(t, doc)).catch(e => say('OCR failed: ' + e.message)).finally(() => active.delete(doc));
  }

  // Start when a document is first drawn.
  const drawPages = draw;
  draw = (...a) => { if (cur && cur.doc && !seen.has(cur.doc)) start(cur); return drawPages(...a); };

  // Contents, index, foreword and amendment pages stay as printed.
  function isIndex(text) {
    const heading = /^\s*(\(?[ivx]+\)\s*)?(table of contents|contents|index|foreword|amendments|(record of )?amendments( and corrigenda)?)(\s*\(?(cont[a-z'.]*|[ivx]+)\)?)?\s*$/i;
    if (text.split('\n').filter(l => l.trim()).slice(0, 8).some(l => heading.test(l) || /^\s*(FOREWORD|AMENDMENTS|RECORD OF AMENDMENTS)\b/.test(l))) return true;
    const words = text.split(/\s+/).filter(Boolean);
    const numbers = words.filter(w => /^\d+(\.\d+)*\.*$/.test(w)).length;
    const sections = words.filter(w => /^\d+\.\d+(\.\d+)*$/.test(w)).length;
    // Table values such as 2.25 look like section numbers, so also ask for page references or dot leaders.
    const refs = text.split('\n').filter(l => /(\.\s?){5,}|\s(\d{1,2}|APP\s?\d)\s?-\s?\d{1,3}\s*$/i.test(l)).length;
    return refs >= 8 && sections >= 8 && numbers > words.length * .18;
  }

  // Reflow uses the OCR text for scanned pages.
  const flow = flowPage;
  flowPage = async (t, n, box) => {
    const page = t.ocr && t.ocr.pages[n];
    const text0 = page && page.text || (await (await t.doc.getPage(n)).getTextContent()).items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('');
    if (isIndex(text0)) {
      const c = await picture(t.doc, n);
      box.textContent = '';
      const fig = el('div', box, 'fig'), img = el('img', fig);
      img.src = c.toDataURL('image/jpeg', .9); img.alt = 'Page ' + n + ' as printed';
      fig.title = 'Tap to enlarge'; fig.onclick = () => fig.classList.toggle('big');
      box.style.height = '';
      return;
    }
    // OCR text has no positions, so it cannot keep tables. Use it only when the PDF has no real text.
    const own = (await (await t.doc.getPage(n)).getTextContent()).items.map(i => i.str).join('').replace(/\s/g, '');
    if (!page || !page.text || own.length > 200) return flow(t, n, box);
    box.textContent = '';
    let text = '';
    const add = () => { if (text) el('p', box, '', text); text = ''; };
    page.text.split('\n').forEach(raw => {
      const s = raw.trim();
      if (!s) return add();
      if (STARTS.test(s) || /[.:।]$/.test(text) && !/^[a-z]/.test(s)) add();
      text = /\w-$/.test(text) ? text + s : (text ? text + ' ' : '') + s;
    });
    add();
  };

  // In menus, centre the circle on the text, not on the glyph inside it.
  el('style', document.head, '', '#rowMenu .ob,#offline .ob{vertical-align:middle;position:relative;top:-1px}');

  // A trailing ✓ in a menu is drawn as the same round tick as in the tree.
  const popupOf = openPopup;
  openPopup = (...a) => {
    popupOf(...a);
    popup.querySelectorAll('button').forEach(b => {
      if (!b.textContent.endsWith(' ✓')) return;
      b.textContent = b.textContent.slice(0, -2);
      el('span', b, 'ob ok').style.marginLeft = '8px';
    });
  };

  // The reader's "Saved ✓" gets the round tick too.
  const badgesOf = badges;
  badges = () => {
    badgesOf();
    const label = $('offline').querySelector('span');
    if (!label.textContent.endsWith(' ✓')) return;
    label.textContent = label.textContent.slice(0, -2);
    el('span', label, 'ob ok').style.marginLeft = '6px';
  };

  // "Run OCR" in each PDF's menu.
  const menuOf = rowMenu;
  rowMenu = (row, name, items) => {
    const b = row.querySelector(':scope > .item[data-id]');
    menuOf(row, name, !b ? items : () => kinds.get(b.dataset.id) > 1 ? items() : [...items(), [hasOcr(b.dataset.id) ? 'Run OCR ✓' : 'Run OCR', () => {
      const id = b.dataset.id;
      forced.add(id); openDoc({ id, name, pdf: true });
      const t = tabs.find(t => t.id === id);
      if (t && t.doc) start(t);
    }]]);
  };
})();
