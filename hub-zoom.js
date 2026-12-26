// Aviation Hub: Ctrl +, -, 0 and Ctrl + wheel zoom the open PDF, not the whole page.
(() => {
const apps_ = new Map();   // app window -> {origin, open}
const frameOf = win => { for (let w = win; w && w !== window; w = w.parent) { const f = frames.find(f => f && f.contentWindow === w); if (f) return f; if (w === w.parent) break; } };
addEventListener('message', e => {
  if (!e.data || typeof e.data.zoomState !== 'boolean' || !e.origin.endsWith('.googleusercontent.com') || !frameOf(e.source)) return;
  apps_.set(e.source, { origin: e.origin, open: e.data.zoomState });
});
function send(event, dir) {
  const hit = [...apps_].find(([w, a]) => { const f = !w.closed && a.open && frameOf(w); return f && f.style.visibility !== 'hidden'; });
  if (!hit) return;   // no PDF on screen: the browser zooms as usual
  event.preventDefault(); hit[0].postMessage({ hubZoom: dir }, hit[1].origin);
}
addEventListener('keydown', e => {
  const dir = { '+': 1, '=': 1, '-': -1, '_': -1, '0': 0 }[e.key];
  if ((e.ctrlKey || e.metaKey) && !e.altKey && dir !== undefined) send(e, dir);
}, true);
let last = 0;
addEventListener('wheel', e => {
  if (!e.ctrlKey) return;
  if (Date.now() - last > 150) { last = Date.now(); send(e, e.deltaY < 0 ? 1 : -1); } else e.preventDefault();
}, { passive: false });
})();
