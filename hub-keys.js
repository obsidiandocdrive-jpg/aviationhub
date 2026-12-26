// Numpad . menu, 0 sidebar of the app on screen, 1-4 apps, 5-9 and arrows go to that app.
(() => {
  const readers = new Map();   // library window -> its origin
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
  const toggleMenu = () => { reclaim(); open_($('side').hidden); };
  window.hubDot = toggleMenu;   // used by the Device page
  addEventListener('message', e => {
    if (!e.origin.endsWith('.googleusercontent.com') || !e.data) return;
    if (e.data.hub === 'hello') readers.set(e.source, e.origin);
    if (e.data.hub === 'dot' && readers.has(e.source)) toggleMenu();
  });
  // The Device page is part of this site, so its menu button can be pressed from here.
  function sidebarKey() {
    const frame = frames[current()];
    try {
      const button = frame && frame.contentDocument && frame.contentDocument.getElementById('burger');
      if (button) return button.click();
    } catch (e) {}
    pass('Numpad0');
  }
  hubKey = n => {
    if (n === 0) return sidebarKey();
    if (n <= 4) { if (apps[n - 1]) { reclaim(); show(n - 1); } return; }
    pass('Numpad' + n);
  };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'NumpadDecimal' && !e.repeat && !e.target.closest('input, textarea, select')) { e.preventDefault(); toggleMenu(); }
    if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && $('side').hidden) { e.preventDefault(); pass(e.code); }
  });
})();
