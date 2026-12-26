// Cached filename index of the whole device folder. Load after the Hub's main script.
(() => {
  const MAX = 200, last = new Map();   // latest query of each library window
  let data = [], flat = null, loadedFor = null, used = '', stored = 0, working = false, building = false, access = true;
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
    const starts = mode === 'starts';   // file name begins with the text, from the first character
    const words = starts || mode === 'exact' || /^".+"$/.test(q) ? [phrase] : phrase.split(' ');
    if (!flat) flat = data.flatMap(([path, names]) => names.map(n => { const [name, time] = Array.isArray(n) ? n : [n, 0]; return [clean(name), name, path, clean(path), time]; }));
    const found = [];
    for (const [low, name, path, lowPath, time] of flat) {
      const text = mode === 'path' ? low + ' ' + lowPath : low;
      if (starts ? !text.startsWith(phrase) : !words.every(w => text.includes(w))) continue;
      found.push([path, name, time]);
    }
    // Sort every match before cutting the list to the first 200.
    found.sort((a, b) => ((sort === 'modified' ? a[2] - b[2] : sort === 'path' ? natural(a[0], b[0]) : 0) || natural(a[1], b[1])) * (desc ? -1 : 1));
    const results = found.slice(0, MAX), total = found.length;
    win.postMessage({ hubResults: { q, mode, sort, desc, results, total, count: flat.length, building, access } }, askers.get(win));
  }
  const tell = () => { flat = null; last.forEach((q, win) => answer(win)); };

  // Takes the names from the Hub's own folder scan, so the folder is read only once.
  async function update(dir) {
    if (!files || lastDir !== dir || signature === used) return;
    used = signature;
    const { listed, todo } = tree();
    building = todo.length > 0;
    // Until the scan finishes, folders not read yet keep their saved names.
    const names = new Map(building ? data : []);
    listed.forEach(path => {
      const found = cache.get(path).found;
      if (found.length) names.set(path, found.map(f => [f.file.name, f.file.lastModified])); else names.delete(path);
    });
    data = [...names]; tell();
    // Save when complete, and now and then during a long scan.
    if (building && Date.now() - stored < 30000) return;
    stored = Date.now();
    await idb('readwrite', s => s.put({ dir, data }, 'index')).catch(() => {});
  }

  // Loads the saved index, then follows the Hub's scan.
  async function tick() {
    if (working) return;
    working = true;
    try {
      await ready;
      const dir = folder;
      if (!dir) { data = []; loadedFor = null; flat = null; return; }
      if (loadedFor !== dir) {
        const s = await idb('readonly', s => s.get('index')).catch(() => null);
        data = s && await s.dir.isSameEntry(dir) ? s.data : []; loadedFor = dir; used = ''; tell();
      }
      const had = access;
      access = await dir.queryPermission({ mode: 'read' }) === 'granted';
      if (had !== access) tell();
      if (access) await update(dir);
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
