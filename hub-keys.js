// Numpad 0 menu, 1-4 apps, 5-9 and arrows go to the library on screen.
(() => {
  const readers = new Map();   // library window -> its origin
  addEventListener('message', e => {
    if (e.origin.endsWith('.googleusercontent.com') && e.data && e.data.hub === 'hello') readers.set(e.source, e.origin);
  });
  const current = () => [...$('nav').children].findIndex(b => b.getAttribute('aria-current') === 'true');
  function inside(win, frame) {
    for (let w = win; w && w !== window; w = w.parent) {
      if (w === frame.contentWindow) return true;
      if (w === w.parent) break;
    }
    return false;
  }
  function pass(code) {
    const frame = frames[current()];
    if (frame) readers.forEach((origin, win) => { if (inside(win, frame)) win.postMessage({ hubShortcut: code }, origin); });
  }
  // Take the keyboard back from the app being left.
  const reclaim = () => { $('menu').focus({ preventScroll: true }); $('menu').blur(); };
  hubKey = n => {
    if (n === 0) { reclaim(); return open_($('side').hidden); }
    if (n <= 4) { if (apps[n - 1]) { reclaim(); show(n - 1); } return; }
    pass('Numpad' + n);
  };
  addEventListener('keydown', e => {
    if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !e.ctrlKey && !e.altKey && !e.metaKey && $('side').hidden) {
      e.preventDefault(); pass(e.code);
    }
  });
})();
