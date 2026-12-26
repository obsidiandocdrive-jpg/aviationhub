// Device page inside the Hub. Load after the Hub's main script.
// Folder button: opens device.html. Reload icon beside it: picks another folder.
(() => {
  if (!CAN) return;
  let page = null, shownFor = null;

  // device.html keeps its folder in its own database: hand it the Hub's folder.
  const share = dir => new Promise((ok, no) => {
    const r = indexedDB.open('device-files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const d = r.result, t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      dir ? s.put(dir, 'root') : s.delete('root');
      t.oncomplete = () => { d.close(); ok(); };
      t.onerror = () => { d.close(); no(t.error); };
    };
  });

  function drop() {
    if (page) page.remove();
    page = shownFor = null;
    $('pick').removeAttribute('aria-current');
  }

  async function showDevice() {
    const dir = folder; if (!dir) return;
    open_(false);
    if (page && shownFor !== dir) drop();
    if (!page) {
      try { await share(dir); } catch (e) { return alert('Could not open the device page: ' + e.message); }
      if (page || dir !== folder) return;
      page = document.createElement('iframe');
      page.title = 'Device files'; shownFor = dir;
      page.allow = 'clipboard-read; clipboard-write; fullscreen';
      // The Hub menu changes the folder, so the page's own folder button is hidden.
      page.onload = () => {
        const doc = page && page.contentDocument; if (!doc || !doc.head) return;
        const css = doc.createElement('style'); css.textContent = '#folder{display:none!important}'; doc.head.append(css);
      };
      page.src = 'device.html';
      $('main').appendChild(page);
    }
    frames.forEach(f => f && (f.style.visibility = 'hidden'));
    page.style.visibility = 'visible';
    [...$('nav').children].forEach(b => b.removeAttribute('aria-current'));
    $('pick').setAttribute('aria-current', 'true');
    $('ext').href = 'device.html'; $('ext').hidden = false;
  }

  async function choose() {
    let dir;
    try { dir = await showDirectoryPicker({ id: 'library', mode: 'read' }); }
    catch (e) { if (e.name !== 'AbortError') alert(e.message); return; }
    drop();
    try { localStorage.removeItem('dev:tabs2'); } catch (e) {}   // documents open from the old folder
    const done = useFolder(dir);
    showDevice();
    await done;
  }

  const reload = document.createElement('button');
  reload.id = 'reload'; reload.title = 'Change folder'; reload.setAttribute('aria-label', reload.title);
  reload.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/></svg>';
  reload.onclick = choose;
  $('folder').insertBefore(reload, $('forget'));

  const baseLabel = label;
  label = () => { baseLabel(); reload.hidden = !folder; };
  reload.hidden = !folder;

  const showApp = show;
  show = i => {
    if (page && !apps[i].newTab) { page.style.visibility = 'hidden'; $('pick').removeAttribute('aria-current'); }
    showApp(i);
  };

  $('pick').onclick = () => folder ? showDevice() : choose();
  $('forget').onclick = () => { drop(); $('ext').hidden = true; share(null).catch(() => {}); useFolder(null); if (apps.length) show(0); };
})();
