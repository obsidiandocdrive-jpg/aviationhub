// Aviation Hub: writes files sent by an app into a folder you choose, keeping subfolders.
(() => {
let dir = null, asking = null;
const clean = s => String(s).replace(/[\\/:*?"<>|]/g, '-').replace(/^\.+/, '_').trim() || '_';
const ours = win => { for (let w = win; w && w !== window; w = w.parent) { if (frames.some(f => f && f.contentWindow === w)) return true; if (w === w.parent) break; } return false; };
function choose() {
  return asking || (asking = new Promise((ok, no) => {
    const bar = document.createElement('div'); bar.id = 'saveBar';
    bar.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:6;display:flex;gap:6px';
    const make = (text, back, fn) => { const b = document.createElement('button'); b.textContent = text; b.style.cssText = 'padding:10px 16px;border:0;border-radius:20px;color:#fff;cursor:pointer;background:' + back; b.onclick = fn; bar.append(b); };
    const end = () => { bar.remove(); asking = null; };
    make('Choose folder to save into', '#1f3864', async () => {
      try { dir = await showDirectoryPicker({ id: 'save-all', mode: 'readwrite' }); end(); ok(); } catch (e) {}
    });
    make('Cancel', '#7b8496', () => { end(); no(new Error('No folder was chosen.')); });
    document.body.append(bar);
  }));
}
addEventListener('message', async e => {
  const m = e.data && e.data.hubSave;
  if (!m || !e.origin.endsWith('.googleusercontent.com') || !ours(e.source)) return;
  const reply = data => e.source.postMessage({ hubSaved: { n: m.n, ...data } }, e.origin);
  reply({ ack: true });
  try {
    if (!window.showDirectoryPicker) throw new Error('Saving to a folder needs Chrome or Edge.');
    if (m.fresh) dir = null;
    if (!dir) await choose();
    let at = dir;
    for (const part of m.path) at = await at.getDirectoryHandle(clean(part), { create: true });
    const out = await (await at.getFileHandle(clean(m.name), { create: true })).createWritable();
    await out.write(m.blob); await out.close();
    reply({ ok: true });
  } catch (err) { reply({ error: err.message }); }
});
})();
