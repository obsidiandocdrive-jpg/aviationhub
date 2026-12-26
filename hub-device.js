// Adds Device Explorer to the Hub menu. Load after the Hub's main script.
(() => {
  const entry = { name: 'Device Explorer', url: 'device.html' };
  // Folders are now chosen inside Device Explorer, so the menu's folder row goes.
  const css = document.createElement('style'); css.textContent = '#folder{display:none!important}'; document.head.append(css);

  // Hand over the folder the Hub was using, then stop reading it here.
  const move = () => new Promise((ok, no) => {
    const r = indexedDB.open('device-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const d = r.result, t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      s.put(folder, 'root');   // the Explorer adds it to its list, without duplicates
      t.oncomplete = () => { d.close(); ok(); };
      t.onerror = () => { d.close(); no(t.error); };
    };
  });

  // The Hub draws its menu before this entry exists, so remember separately that it was last open.
  let was = ''; try { was = localStorage.getItem('explorerLast'); } catch (e) {}
  const showApp = show;
  show = i => {
    showApp(i);
    if (!apps[i].newTab) try { localStorage.setItem('explorerLast', apps[i].url === entry.url ? '1' : ''); } catch (e) {}
  };

  ready.then(async () => {
    if (folder) { await move(); await useFolder(null); }
  }).catch(e => console.error('Device Explorer:', e)).then(() => {
    LOCAL.push(entry);
    if (!apps.length) return;
    draw(apps.slice());
    if (was) show(apps.indexOf(entry));
  });
})();
