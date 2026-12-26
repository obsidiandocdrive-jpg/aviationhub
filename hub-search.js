// Cached filename index of the whole device folder. Load after the Hub's main script.
(() => {
  const MAX = 200, last = new Map();   // latest query of each library window
  let data = [], flat = null, saved = null, loadedFor = null, doneFor = null, working = false, building = false, access = true;
  const sdb = new Promise((ok, no) => {
    const r = indexedDB.open('hub-search', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  async function idb(mode, act) {
    const d = await sdb;
    return new Promise((ok, no) => {
      const t = d.transaction('kv', mode), r = act(t.objectStore('kv'));
      t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error);
    });
  }
  const natural = new Intl.Collator(undefined, { numeric: true }).compare;
  const clean = s => s.replace(/\s+/g, ' ').toLowerCase();
  function answer(win) {
    if (win.closed) return last.delete(win);
    const { q, mode, sort, desc } = last.get(win), phrase = clean(q.replace(/"/g, ''));
    const words = mode === 'exact' || /^".+"$/.test(q) ? [phrase] : phrase.split(' ');
    if (!flat) flat = data.flatMap(([path, names]) => names.map(n => { const [name, time] = Array.isArray(n) ? n : [n, 0]; return [clean(name), name, path, clean(path), time]; }));
    const found = [];
    for (const [low, name, path, lowPath, time] of flat) {
      const text = mode === 'path' ? low + ' ' + lowPath : low;
      if (!words.every(w => text.includes(w))) continue;
      found.push([path, name, time]);
    }
    // Sort every match before cutting the list to the first 200.
    found.sort((a, b) => ((sort === 'modified' ? a[2] - b[2] : sort === 'path' ? natural(a[0], b[0]) : 0) || natural(a[1], b[1])) * (desc ? -1 : 1));
    const results = found.slice(0, MAX), total = found.length;
    win.postMessage({ hubResults: { q, mode, sort, desc, results, total, count: flat.length, building, access } }, askers.get(win));
  }
  const tell = () => { flat = null; last.forEach((q, win) => answer(win)); };

  async function build(dir) {
    const resume = saved && saved.queue, first = !saved || !!resume;
    const queue = resume ? saved.queue : [['', dir]], out = resume ? saved.data : [];
    let told = Date.now(), stored = Date.now();
    building = true; if (first) data = out;   // first scan: search what is found so far
    while (queue.length) {
      if (folder !== dir) return;
      const [path, handle] = queue[queue.length - 1], names = [], subs = [];
      try {
        for await (const h of handle.values()) {
          if (h.kind === 'directory') subs.push([path ? path + '/' + h.name : h.name, h]);
          else if (/\.pdf$/i.test(h.name)) names.push(h);
        }
      } catch (e) {
        if (await dir.queryPermission({ mode: 'read' }) !== 'granted') return;
        if (!path) throw e;
      }
      // Read each file's modified date, 100 at a time.
      for (let i = 0; i < names.length; i += 100) {
        const part = await Promise.all(names.slice(i, i + 100).map(async h => [h.name, await h.getFile().then(f => f.lastModified, () => 0)]));
        names.splice(i, part.length, ...part);
      }
      queue.pop(); for (const s of subs) queue.push(s);
      if (names.length) out.push([path, names]);
      if (Date.now() - told > 3000) { told = Date.now(); tell(); }
      // Keep the first scan as it goes, so closing the Hub does not lose it.
      if (first && Date.now() - stored > 60000) { stored = Date.now(); await idb('readwrite', s => s.put({ dir, data: out, queue }, 'index')).catch(() => {}); }
    }
    data = out; doneFor = dir; saved = { dir, data: out, queue: null };
    await idb('readwrite', s => s.put(saved, 'index')).catch(() => {});
  }

  // Loads the saved index, then updates it once each time the Hub opens.
  async function tick() {
    if (working) return;
    working = true;
    try {
      await ready;
      const dir = folder;
      if (!dir) { data = []; saved = loadedFor = doneFor = null; flat = null; return; }
      if (loadedFor !== dir) {
        const s = await idb('readonly', s => s.get('index')).catch(() => null);
        saved = s && await s.dir.isSameEntry(dir) ? s : null;
        data = saved ? saved.data : []; loadedFor = dir; tell();
      }
      if (doneFor === dir) return;
      if (!askers.size) return;   // update the index only after the Library has asked for files
      const had = access;
      access = await dir.queryPermission({ mode: 'read' }) === 'granted';
      if (!access) { if (had) tell(); return; }
      try { await build(dir); }
      finally { building = false; tell(); }
    } catch (e) { console.error('Device index:', e); }
    finally { working = false; }
  }
  addEventListener('message', e => {
    const s = e.data && e.data.hubSearch;
    if (!s || typeof s.q !== 'string' || !askers.has(e.source) || e.origin !== askers.get(e.source)) return;
    last.set(e.source, { q: s.q, mode: s.mode, sort: s.sort, desc: s.desc }); answer(e.source); tick();
  });
  setInterval(tick, 3000); tick();
})();
