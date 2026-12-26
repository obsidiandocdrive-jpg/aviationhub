// OCR for scanned pages: Google Drive when online, Tesseract in the browser otherwise.
(() => {
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const forced = new Set(), active = new Set(), seen = new WeakSet();
  const viaSync = typeof remote === 'function';   // Device Explorer; the library calls its script directly
  let chain = Promise.resolve(), worker = null;
  const account = (name, arg) => viaSync ? connect().then(() => remote(name, arg)) : call(name, arg, 120000);
  const scanned = async (doc, n) =>
    (await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join('').replace(/\s/g, '').length < 40;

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
    if (!list.length) { if (force) say('This PDF already has text. OCR is not needed.'); return; }
    const bytes = await doc.getData();
    const h = SparkMD5.ArrayBuffer.hash(bytes.slice().buffer), key = 'ocr_' + h;
    const kept = await store(key) || { h, pages: {} };
    if (navigator.onLine) try {
      const shared = await account('getOcr', h);
      if (shared) for (const n in shared.pages)
        if (!kept.pages[n] || shared.pages[n].by === 'drive') kept.pages[n] = shared.pages[n];
    } catch (e) {}
    t.ocr = kept; repaintFlow(t);
    const todo = list.filter(n => force || !kept.pages[n] || (navigator.onLine && kept.pages[n].by === 'browser'));
    todo.sort((a, b) => (a < t.page) - (b < t.page) || a - b);   // start with the page being read
    const line = el('div', $('jobs'));
    const upload = async () => {
      if (!kept.dirty || !navigator.onLine) return;
      try { await account('saveOcr', { h, pages: kept.pages }); kept.dirty = false; await store(key, kept); } catch (e) {}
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
    if (active.has(doc)) return;
    active.add(doc);
    chain = chain.then(() => run(t, doc)).catch(e => say('OCR failed: ' + e.message)).finally(() => active.delete(doc));
  }

  // Start when a document is first drawn.
  const drawPages = draw;
  draw = (...a) => { if (cur && cur.doc && !seen.has(cur.doc)) start(cur); return drawPages(...a); };

  // Reflow uses the OCR text for scanned pages.
  const flow = flowPage;
  flowPage = async (t, n, box) => {
    const page = t.ocr && t.ocr.pages[n];
    if (!page || !page.text) return flow(t, n, box);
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

  // "Run OCR" in each PDF's menu.
  const menuOf = rowMenu;
  rowMenu = (row, name, items) => {
    const b = row.querySelector(':scope > .item[data-id]');
    menuOf(row, name, !b ? items : () => kinds.get(b.dataset.id) > 1 ? items() : [...items(), ['Run OCR', () => {
      const id = b.dataset.id;
      forced.add(id); openDoc({ id, name, pdf: true });
      const t = tabs.find(t => t.id === id);
      if (t && t.doc) start(t);
    }]]);
  };
})();
