// Aviation Hub: sends the saved file names to the library before folder access is allowed.
// Load after hub-search.js.
(() => {
  const savedIndex = () => new Promise(ok => {
    const r = indexedDB.open('hub-search', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => ok(null);
    r.onsuccess = () => {
      const g = r.result.transaction('kv').objectStore('kv').get('index');
      g.onsuccess = () => { r.result.close(); ok(g.result); };
      g.onerror = () => { r.result.close(); ok(null); };
    };
  });
  addEventListener('message', async e => {
    // The Hub's own listener runs first and adds library windows to askers.
    if (!e.data || e.data.hub !== 'files' || !askers.has(e.source) || e.origin !== askers.get(e.source)) return;
    await ready;
    const dir = folder; if (!dir || files) return;
    const s = await savedIndex();
    if (!s || !s.data || !await s.dir.isSameEntry(dir) || dir !== folder || files) return;
    e.source.postMessage({ hubNames: { name: dir.name, data: s.data } }, e.origin);
  });
})();
