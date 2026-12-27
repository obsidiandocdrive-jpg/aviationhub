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
  function post(message) {
    const frame = frames[current()];
    if (frame) readers.forEach((origin, win) => { if (inside(win, frame)) win.postMessage(message, origin); });
  }
  const pass = code => post({ hubShortcut: code });
  // Take the keyboard back from the app being left.
  const reclaim = () => { $('menu').focus({ preventScroll: true }); $('menu').blur(); };
  // An app that is still loading cannot pass keys back, so the Hub keeps the keyboard until it is ready.
  // Ready means: it has said hello, or (for an app that never does) it has had time to load.
  let talks = new Set(); try { talks = new Set(JSON.parse(localStorage.getItem('talks')) || []); } catch (e) {}
  function release(frame) {
    if (!frame.inert) return;
    frame.inert = false;
    if (frames[current()] === frame) wake();
  }
  function hold(frame) {
    if (frame.held) return;
    frame.held = frame.inert = true;
    const url = frame.getAttribute('src'), local = new URL(url, location.href).origin === location.origin;
    frame.addEventListener('load', () => {
      if (local) release(frame); else setTimeout(release, talks.has(url) ? 30000 : 4000, frame);
    });
    setTimeout(release, 45000, frame);   // never locked for good
    if (local) try {   // it may have loaded already
      const d = frame.contentDocument;
      if (d.readyState === 'complete' && d.URL !== 'about:blank') release(frame);
    } catch (e) {}
  }
  // Give the keyboard to the app on screen, so its shortcuts work without a click.
  function wake() {
    const frame = frames[current()];
    if (!frame || !$('side').hidden) return;
    hold(frame);
    if (frame.inert) return reclaim();
    frame.focus({ preventScroll: true });
    // Firefox drops a hand-over made in the same moment as the switch, so it is made a little later.
    // Apps Script apps sit a few frames deeper: the app then takes the focus itself.
    setTimeout(() => {
      if (frames[current()] !== frame || !$('side').hidden) return;   // switched again, or the menu is open
      frame.focus({ preventScroll: true });
      post({ hubFocus: 1 });
    }, 150);
  }
  const showApp = show;
  show = i => { showApp(i); if (apps[i] && !apps[i].newTab) wake(); };
  const toggleMenu = () => { reclaim(); open_($('side').hidden); wake(); };
  window.hubDot = toggleMenu;   // used by the Device page
  addEventListener('message', e => {
    if (!e.origin.endsWith('.googleusercontent.com') || !e.data) return;
    if (e.data.hub === 'hello') {
      readers.set(e.source, e.origin);
      const ready = frames.find(f => f && inside(e.source, f));
      if (!ready) return;
      talks.add(ready.getAttribute('src'));
      try { localStorage.setItem('talks', JSON.stringify([...talks])); } catch (err) {}
      if (ready.inert) release(ready);
      else if (frames[current()] === ready) wake();   // the app on screen has just finished loading
    }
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
  $('shade').addEventListener('click', wake);
  $('close').addEventListener('click', wake);
  // Ctrl + O, W and arrows pressed while the Hub itself has the keyboard go to the app on screen.
  function reader(e) {
    const mod = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey;
    const code = mod && /^(KeyO|KeyW|ArrowLeft|ArrowRight)$/.test(e.code) ? e.code
      : e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyW' ? 'KeyW' : '';
    // Zoom and turn keys have to be handed to the Device page too.
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey && $('side').hidden && !e.target.closest('input, textarea, select')
      && /^(Minus|Equal|Digit0|BracketLeft|BracketRight)$/.test(e.code) ? e.code : '';
    if (plain) {
      const frame = frames[current()];
      if (!frame) return false;
      try {
        const w = frame.contentWindow;
        w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: e.key, code: plain, bubbles: true, cancelable: true }));
      } catch (err) {
        if (!plain.startsWith('Bracket')) return false;   // zoom is already passed on below
        post({ hubFocus: 1 }); pass('Key' + plain);
      }
      e.preventDefault(); frame.focus({ preventScroll: true });
      return true;
    }
    if (!code) return false;
    if (code === 'KeyO') e.preventDefault();   // never the browser's own file window
    const frame = frames[current()];
    if (!frame || !$('side').hidden) return true;
    e.preventDefault();
    frame.focus({ preventScroll: true });
    try {
      const w = frame.contentWindow, key = { KeyO: 'o', KeyW: 'w' }[code] || code;
      w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key, code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, bubbles: true, cancelable: true }));
    } catch (err) { post({ hubFocus: 1 }); pass('Ctrl' + code); }   // the library is on another site
    return true;
  }
  addEventListener('keydown', e => {
    if (reader(e)) return;
    const app = e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && /^Digit([1-4])$/.exec(e.code);
    if (app) { e.preventDefault(); if (!e.repeat) hubKey(Number(app[1])); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Escape') wake();
    if (e.code === 'NumpadDecimal' && !e.repeat && !e.target.closest('input, textarea, select')) { e.preventDefault(); toggleMenu(); }
    if (!$('side').hidden || e.target.closest('input, textarea, select')) return;
    // \ goes to the search box of the app on screen.
    if (e.key === '\\') {
      e.preventDefault(); wake();
      const frame = frames[current()];
      try {
        const q = frame && frame.contentDocument && frame.contentDocument.getElementById('q');   // the Device page
        if (q) { q.focus(); q.select(); return; }
      } catch (err) {}
      return pass('Backslash');
    }
    const zoom = e.code !== 'Numpad0' && { '-': 'Minus', '_': 'Minus', '=': 'Equal', '+': 'Equal', '0': 'Digit0' }[e.key];
    if (zoom || /^Arrow(Left|Right|Up|Down)$/.test(e.code)) { e.preventDefault(); pass(zoom || e.code); }
  });
  wake();
})();
