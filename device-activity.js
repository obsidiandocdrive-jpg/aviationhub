// Include after the other add-ons: <script src="device-activity.js"></script>
// Activity: download and offline-save queue with retry, plus background processes.
(() => {
const RETRY_AFTER = [2000, 5000, 15000];   // three automatic retries, then manual
const active = j => ['queued', 'running', 'retrying'].includes(j.status);
const locked = id => typeof lockedRoot === 'function' ? lockedRoot(id) : null;
const toBlob = d => new Blob([d instanceof Blob ? d : bytesOf(d)]);
let jobs = load('activity', []), procs = [], working = false, paused = false, filter = 'all', timer = 0, drawing_ = 0;
jobs.forEach(j => { if (active(j)) { j.status = 'failed'; j.error = 'Interrupted when the app closed.'; } });
const save = () => {
  const done = jobs.filter(j => !active(j)).slice(-200);
  jobs = jobs.filter(j => active(j) || done.includes(j)); keepLocal('activity', jobs);
};

document.head.appendChild(document.createElement('style')).textContent = `
#body{position:relative}
#activity{position:absolute;top:0;bottom:0;right:0;z-index:8;overflow:auto;background:var(--bg);color:var(--ink);padding:20px clamp(12px,3vw,32px)}
#activity>div{max-width:1100px;margin:0 auto}
#activity h2{margin:0;font-size:20px}#activity h3{margin:24px 0 8px;font-size:14px}
.ahead{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#activity .ahead h2{margin-right:auto}.ahead button:disabled{opacity:.4;cursor:default}
.asum{display:flex;flex-wrap:wrap;margin:14px 0;background:var(--panel);border:1px solid var(--line);border-radius:10px}
.asum button{flex:1;min-width:110px;border:0;border-radius:0;border-bottom:3px solid transparent;background:none;text-align:left;padding:10px 14px;color:var(--mute)}
.asum button b{display:block;font-size:22px;color:var(--ink);font-variant-numeric:tabular-nums}
.asum button[aria-pressed=true]{border-bottom-color:#0b57d0}
.atable{background:var(--panel);border:1px solid var(--line);border-radius:10px}
.arow{display:grid;grid-template-columns:minmax(0,1fr) 110px 130px 70px 180px;gap:12px;align-items:center;padding:10px 14px;border-top:1px solid var(--line)}
.arow:first-child{border-top:0}.arow.th{font-size:12px;font-weight:600;color:var(--mute);padding-block:8px}
.arow .name{overflow-wrap:anywhere}.arow small{display:block;color:var(--mute);font-size:12px}
.arow .bad{color:#c62828}
.pill{justify-self:start;font-size:12px;font-weight:600;border-radius:6px;padding:2px 8px;background:#e9eef6;color:#1b2b36}
.pill.running{background:#c2e7ff}.pill.retrying{background:#fff4c2}.pill.failed{background:#fadbdb}.pill.done{background:#dcf5e3}
.aacts{display:flex;gap:6px;justify-content:flex-end}.aacts button{font-size:12px;padding:4px 10px}
.anone{padding:18px 14px;color:var(--mute)}
.abar{grid-column:1/-1;height:3px;overflow:hidden;border-radius:2px;background:var(--line)}.abar i{display:block;height:100%;background:#0b57d0}
body:is([data-theme=dark],[data-theme=black]) .abar i{background:#8ab4f8}
.abar.unsure i{width:30%;animation:aslide 1.5s linear infinite}@keyframes aslide{from{transform:translateX(-100%)}to{transform:translateX(340%)}}
@media(prefers-reduced-motion:reduce){.abar.unsure i{animation:none;width:100%;opacity:.45}}
.ahead .ib{display:flex;align-items:center;justify-content:center;width:40px;height:40px;padding:0;border-radius:50%}.ahead .ib .ic{color:var(--ink)}
#side [data-p=activity]{position:relative}#side [data-p=activity].open{color:#0b57d0}#side [data-p=activity].open .ic{background:#0b57d0;color:#fff}
#abadge{position:absolute;top:0;right:8px;min-width:18px;border-radius:9px;padding:0 5px;font:600 11px/18px system-ui;background:#0b57d0;color:#fff}
#abadge.bad{background:#c62828}
@media(max-width:760px){.arow{grid-template-columns:1fr auto}.arow .name{grid-column:1/-1}.arow.th{display:none}.aacts{grid-column:1/-1;justify-content:flex-start}}`;

Object.assign(ICONS, { a_pause: 'M9 5v14M15 5v14', a_play: 'M7 5l12 7-12 7z', a_clear: 'M4 7h16M10 3h4M6 7l1 14h10l1-14M10 11v6M14 11v6' });
// ---- Page and rail button ----
const page = el('section', $('body')); page.id = 'activity'; page.hidden = true; page.setAttribute('aria-label', 'Activity');
const inner = el('div', page);
const nav = el('button', $('side'), '', 'Activity'); nav.dataset.p = 'activity';
$('refresh').before(nav); ICONS.activity = 'M3 12h4l3-8 4 16 3-8h4'; icon(nav, 'activity');
nav.style.marginTop = 'auto'; $('refresh').style.marginTop = '0';
const badge_ = el('span', nav); badge_.id = 'abadge'; badge_.hidden = true;
const openPage = on => {
  page.hidden = !on; nav.classList.toggle('open', on);
  if (on) { page.style.left = $('side').offsetWidth + 'px'; draw_(); }
};
nav.onclick = () => openPage(page.hidden);
$('side').addEventListener('click', e => { if (!e.target.closest('[data-p=activity]')) openPage(false); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') openPage(false); });

// ---- The queue ----
function add(type, f, group) {
  if (jobs.some(j => j.type === type && j.file.id === f.id && active(j))) return;
  jobs = jobs.filter(j => !(j.type === type && j.file.id === f.id && j.status === 'failed'));
  if (!jobs.some(active)) batchStart = Date.now();
  jobs.push({ key: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), type, group: group || '',
    file: { id: f.id, name: f.name, modified: f.modified || (byId.get(f.id) || {}).modified || '', path: f.path }, status: 'queued', tries: 0, error: '', due: 0, at: Date.now() });
  save(); changed(); pump_();
}
const fail = (message, final) => Object.assign(new Error(message), { final });
function explain(e) {
  if (e.name === 'NotFoundError') return fail('Moved, renamed or deleted. Select Refresh, then retry.', true);
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return fail('Folder access needed. Select Retry and allow it.', true);
  if (e.name === 'NotReadableError') return fail('The file could not be read. If it is cloud-synced, keep it on this device.');
  if (e.name === 'QuotaExceededError') return fail('This device is out of storage.', true);
  return e;
}
async function fileFor(id) {
  if (isLocal(id)) {
    const f = picked.get(id) || await store('dev_' + id); if (f) return f;
    const d = await deviceData(id); if (d) return toBlob(d);
    throw fail('Not available yet. Allow folder access or add the file again.');
  }
  if (typeof handleFor !== 'function') {   // Drive library: use the current saved copy, else fetch it
    const copy = await store('pdf_' + id), meta = byId.get(id);
    return copy && (!meta || copy.stamp === meta.modified) ? toBlob(copy.data) : toBlob(await fetchPdf(id, true));
  }
  const lock = locked(id); if (lock) throw fail('Folder access needed. Select Retry and allow it.', true);
  handles.delete(id);   // a kept handle can be out of date after a file is replaced
  const h = await handleFor(id); if (!h) throw fail('Its folder was removed from the Explorer.', true);
  return h.getFile();
}
// ---- OCR all: scanned pages without text, read in this browser ----
let engine = null;
async function reader() {
  if (!window.Tesseract) await new Promise((ok, no) => {
    const s = el('script', document.head);
    s.onload = ok; s.onerror = () => { s.remove(); no(fail('The OCR engine could not load. Connect to the internet and retry.')); };
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  });
  return engine || (engine = await Tesseract.createWorker('eng+hin'));
}
async function ocrJob(j) {
  const { id } = j.file;
  let file;
  try { file = await fileFor(id); }
  catch (e) { const copy = await store('pdf_' + id); if (!copy) throw e; file = toBlob(copy.data); }
  await workerReady;
  const buf = await file.arrayBuffer(), h = SparkMD5.ArrayBuffer.hash(buf);
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  try {
    const kept = await store('ocr_' + h) || { h, pages: {} }, text = [], todo = [];
    for (let n = 1; n <= doc.numPages; n++) {
      text[n - 1] = (await (await doc.getPage(n)).getTextContent()).items.map(i => i.str).join(' ');
      if (text[n - 1].replace(/\s/g, '').length < 40 && !kept.pages[n]) todo.push(n);
    }
    let done = 0;
    for (const n of todo) {
      if (paused || !jobs.includes(j)) throw Object.assign(new Error(''), { paused: true });
      j.pct = Math.round(done / todo.length * 100);
      j.note = 'Reading scanned page ' + (done + 1) + ' of ' + todo.length; changed();
      const page = await doc.getPage(n), one = page.getViewport({ scale: 1 });
      const view = page.getViewport({ scale: Math.min(1800 / one.width, Math.sqrt(6e6 / (one.width * one.height))) });
      const c = document.createElement('canvas'); c.width = view.width; c.height = view.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: view }).promise;
      kept.pages[n] = { text: (await (await reader()).recognize(c)).data.text.trim(), by: 'browser' };
      c.width = c.height = 0; kept.dirty = true; done++;
      await store('ocr_' + h, kept);   // each page is kept, so a retry carries on from here
    }
    const ids = load('ocrIds', {}); ids[id] = h; keepLocal('ocrIds', ids);
    // Make the OCR text searchable.
    if (Object.keys(kept.pages).length) {
      const f = byId.get(id) || device.files.find(f => f.id === id) || {};
      await store('txt_' + id, { stamp: f.modified || 0, pages: text.map((t, i) => kept.pages[i + 1] ? kept.pages[i + 1].text.replace(/\s+/g, ' ') : t) });
      texts.delete(id);
    }
    j.note = done ? done + ' scanned page(s) read' : 'No scanned pages left to read';
  } finally { doc.destroy(); }
}
window.queueOcr = list => { list.forEach(f => add('ocr', f, '')); say(''); openPage(true); };
async function attempt(j) {
  const { id, name } = j.file;
  if (j.type === 'ocr') return ocrJob(j);
  if (j.type === 'save') {
    await savedReady;
    const old = await store('pdf_' + id);
    if (old && j.file.modified && old.stamp === j.file.modified) { saved[id] = name; stamps[id] = old.stamp; await store('saved', saved); await store('stamps', stamps); showSaved(); return; }
  }
  let file;
  try { file = await fileFor(id); await file.slice(0, 16).arrayBuffer(); }
  catch (e) {
    const copy = j.type !== 'save' && await store('pdf_' + id);
    if (!copy) throw e;
    file = toBlob(copy.data);
  }
  if (j.type === 'save') {
    const stamp = file.lastModified ? new Date(file.lastModified).toISOString() : j.file.modified;
    const data = typeof BIG !== 'undefined' && file.size > BIG ? await new Response(file.stream()).blob() : new Uint8Array(await file.arrayBuffer());
    if (!await keep(j.file, stamp, data)) throw fail('Could not save. The device may be low on storage.');
    if (j.reload) reload(id);
    return;
  }
  if (j.type === 'folder') return writeOut(file, j.file.path || [], name);
  // The file is handed over as it is, without loading all of it into memory.
  const url = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
  const a = el('a', document.body); a.href = url; a.target = '_self';
  a.download = name.replace(/\.(pdf|docx?|pptx?)$/i, '').replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
  a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 300000);
}
async function pump_() {
  if (working || paused) return;
  clearTimeout(timer);
  const now = Date.now(), due = jobs.filter(j => active(j) && j.due <= now), j = due.find(j => j.type !== 'ocr') || due[0];
  if (!j) {
    const next = jobs.filter(active).map(j => j.due);
    if (next.length) timer = setTimeout(pump_, Math.max(100, Math.min(...next) - now));
    return;
  }
  working = true; j.status = 'running'; j.tries++; j.pct = null; busy.add(j.file.id); badges(); changed();
  try { await attempt(j); j.status = 'done'; j.error = ''; }
  catch (err) {
    const e = explain(err), wait = RETRY_AFTER[j.tries - 1];
    j.error = e.message;
    if (e.paused) { j.status = 'queued'; j.tries--; }
    else if (e.final || !wait) j.status = 'failed'; else { j.status = 'retrying'; j.due = Date.now() + wait; }
  }
  j.at = Date.now(); busy.delete(j.file.id); badges(); save(); changed();
  // Browsers drop downloads that start too close together.
  if (j.type === 'download') await new Promise(ok => setTimeout(ok, 1500));
  working = false; pump_();
}
async function retry(list) {
  // Ask for folder access first, while the tap still counts as permission to ask.
  const locks = new Set(list.map(j => locked(j.file.id)).filter(Boolean));
  for (const r of locks) {
    try { if (await r.handle.requestPermission({ mode: 'read' }) === 'granted') { pending = pending.filter(p => p !== r); askAccess(); } }
    catch (e) {}
  }
  list.forEach(j => Object.assign(j, { status: 'queued', tries: 0, error: '', due: 0 }));
  save(); changed(); pump_();
}

// ---- Copies into a chosen folder. Inside the Hub, the Hub does the writing. ----
const HUB = 'https://aviationhub-one.vercel.app', waits = new Map();
let saveDir = null, fresh = false, seq_ = 0;
addEventListener('message', e => {
  const m = e.data && e.data.hubSaved;
  if (m && e.origin === HUB && e.source === window.top && waits.has(m.n)) waits.get(m.n)(m);
});
async function writeOut(file, path, name) {
  const clean = s => String(s).replace(/[\\/:*?"<>|]/g, '-').replace(/^\.+/, '_').trim() || '_';
  const out = /\.pdf$/i.test(name) ? name : name + '.pdf';
  if (window.top === window) {
    if (!saveDir) throw fail('Choose the folder again with Download all, then retry.', true);
    let at = saveDir;
    for (const p of path) at = await at.getDirectoryHandle(clean(p), { create: true });
    const w = await (await at.getFileHandle(clean(out), { create: true })).createWritable();
    await w.write(file); await w.close(); return;
  }
  const n = ++seq_;
  await new Promise((ok, no) => {
    let limit = setTimeout(() => done(fail('Aviation Hub did not answer. Open this app from the updated Hub.', true)), 8000);
    const done = err => { clearTimeout(limit); waits.delete(n); err ? no(err) : ok(); };
    waits.set(n, m => {
      if (m.ack) { clearTimeout(limit); limit = setTimeout(() => done(fail('Saving timed out.')), 600000); }
      else done(m.ok ? null : fail(m.error, /folder|Chrome/.test(m.error)));
    });
    window.top.postMessage({ hubSave: { n, path, name: out, blob: file, fresh } }, HUB);
    fresh = false;
  });
}
window.cancelSaves = () => { jobs = jobs.filter(j => !(j.type === 'save' && active(j))); save(); changed(); };
window.queueToFolder = async list => {
  if (window.top === window) { try { saveDir = await showDirectoryPicker({ id: 'save-all', mode: 'readwrite' }); } catch (e) { return; } }
  fresh = true;
  list.forEach(f => add('folder', f));
  say(''); openPage(true);
};
// ---- Existing actions now go through the queue ----
download = async (id, name) => { add('download', { id, name }); };
downloadFolder = async (title, list) => { say(''); list.forEach(f => add('download', f, title)); };
saveFolder = async (title, list) => { say(''); list.forEach(f => add('save', f, title)); };
const offlineBefore = $('offline').onclick;
$('offline').onclick = () => {
  const s = state(cur.id);
  if (s === 'ok') return offlineBefore();
  add('save', byId.get(cur.id) || cur);
  const j = jobs.find(j => j.type === 'save' && j.file.id === cur.id && active(j));
  if (j) j.reload = s === 'old';
};

// ---- Saving highlights and comments shows as a background process ----
const via = typeof remote === 'function' ? 'remote' : 'call';   // Device Explorer or Library
const sendBefore = window[via];
window[via] = (name, arg, ...rest) => {
  if (name !== 'saveNotes') return sendBefore(name, arg, ...rest);
  const line = el('div', $('jobs'), '', 'Saving highlights and comments: ' + (arg.n === '_folders' ? 'folder list' : arg.n));
  return sendBefore(name, arg, ...rest)
    .catch(e => { line.dataset.failed = '1'; throw e; })
    .finally(() => line.remove());
};

// ---- Background processes: the progress lines the app already writes ----
const lines = new Map();
function watch() {
  const box = $('jobs');
  [...box.children].forEach(node => {
    let p = lines.get(node);
    if (!p && !node.textContent.trim()) return;   // nothing to report yet
    if (!p) { p = { at: Date.now(), node }; lines.set(node, p); procs.push(p); if (procs.length > 50) procs.shift(); }
    p.text = (node.querySelector('span') || node).textContent.trim();
  });
  lines.forEach((p, node) => { if (node.parentNode !== box) { p.ended = Date.now(); p.failed = node.dataset.failed; lines.delete(node); } });
  changed();
}
new MutationObserver(watch).observe($('jobs'), { childList: true, subtree: true, characterData: true });
new MutationObserver(() => changed()).observe($('sync'), { childList: true, subtree: true, characterData: true });
// Progress now shows here, not in the status ring.
setTimeout(() => { const hold = el('div', document.body); hold.hidden = true; hold.append($('jobs')); });

// ---- Drawing ----
const LABEL = { queued: 'Queued', running: 'Running', retrying: 'Retrying', done: 'Completed', failed: 'Failed' };
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function changed() {
  if (!drawing_) drawing_ = setTimeout(() => { drawing_ = 0; draw_(); }, 250);
}
const button_ = (parent, text, fn) => { const b = el('button', parent, '', text); b.onclick = fn; return b; };
function table(heads) {
  const t = el('div', inner, 'atable'), h = el('div', t, 'arow th'); heads.forEach(x => el('span', h, '', x)); return t;
}
function processRow(t, name, detail, status, at, retryFn) {
  const r = el('div', t, 'arow'), n = el('div', r, 'name', name); el('small', n, '', detail);
  el('span', r, '', 'Process'); el('span', r, 'pill ' + status, LABEL[status]); el('span', r, '', at ? clock(at) : '');
  const acts = el('div', r, 'aacts'); if (retryFn) button_(acts, 'Retry now', retryFn);
}
// ---- Progress strip, like the reading line under the toolbar ----
let batchStart = Date.now();
const percentIn = text => {
  const p = /(\d+)%/.exec(text), of = /(\d+) of (\d+)/.exec(text);
  return p ? +p[1] : of && +of[2] ? Math.round(of[1] / of[2] * 100) : null;
};
function strip(row, pct, label) {
  const bar = el('div', row, pct === null ? 'abar unsure' : 'abar'), fill = el('i', bar);
  bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', label);
  if (pct === null) fill.style.animationDelay = -(Date.now() % 1500) + 'ms';   // does not restart on redraw
  else { fill.style.width = Math.min(100, pct) + '%'; bar.setAttribute('aria-valuenow', pct); }
}
function jobRow(t, j) {
    const r = el('div', t, 'arow'), name = el('div', r, 'name', j.file.name);
    if (j.group) el('small', name, '', 'From folder ' + j.group);
    if (j.note) el('small', name, '', j.note);
    if (j.error) el('small', name, 'bad', j.error + (j.status === 'retrying' ? ' Retry ' + j.tries + ' of 3.' : ''));
    el('span', r, '', { save: 'Offline save', folder: 'Folder copy', download: 'Download', ocr: 'OCR' }[j.type]);
    el('span', r, 'pill ' + j.status, j.status === 'done' && j.type === 'download' ? 'Sent to browser' : LABEL[j.status]);
    el('span', r, '', clock(j.at));
    const acts = el('div', r, 'aacts');
    if (j.status === 'failed') button_(acts, 'Retry', () => retry([j]));
    if (j.status === 'done' && j.type === 'download') button_(acts, 'Save again', () => retry([j]));
    if (j.status !== 'running' || j.type === 'ocr') button_(acts, active(j) ? 'Cancel' : 'Remove', () => { jobs = jobs.filter(x => x !== j); save(); draw_(); pump_(); });
    if (j.status === 'running') {
      const line = procs.find(p => !p.ended && p.text.startsWith(j.file.name));
      strip(r, j.pct ?? (line ? percentIn(line.text) : null), j.file.name);
    }
}
function draw_() {
  const count = s => jobs.filter(j => s === 'active' ? active(j) : j.status === s).length;
  const n = count('active'), bad = count('failed');
  badge_.hidden = !n && !bad; badge_.textContent = n || bad; badge_.className = n ? '' : 'bad';
  if (page.hidden) return;
  inner.textContent = '';
  const head = el('div', inner, 'ahead'); el('h2', head, '', 'Activity');
  const tool = (pic, label, fn) => { const b = button_(head, '', fn); b.className = 'ib'; b.title = label; b.setAttribute('aria-label', label); icon(b, pic); };
  tool(paused ? 'a_play' : 'a_pause', paused ? 'Resume queue' : 'Pause queue', () => { paused = !paused; draw_(); pump_(); });
  
  tool('refresh', bad ? 'Retry all failed (' + bad + ')' : 'Retry all failed (nothing has failed)', () => retry(jobs.filter(j => j.status === 'failed')));
  head.lastChild.disabled = !bad;
  tool('a_clear', 'Clear history', () => { jobs = jobs.filter(active); procs = procs.filter(p => !p.ended); save(); draw_(); });
  tool('close', 'Close', () => openPage(false));
  const sum = el('div', inner, 'asum');
  [['all', 'All transfers', jobs.length], ['active', 'In progress', n], ['failed', 'Failed', bad], ['done', 'Completed', count('done')]].forEach(([k, label, v]) => {
    const b = button_(sum, label, () => { filter = k; draw_(); }); el('b', b, '', String(v)); b.setAttribute('aria-pressed', filter === k);
  });
  // What is running now comes first, whichever filter is chosen.
  const running = jobs.filter(j => j.status === 'running');
  const work = procs.filter(x => !x.ended && !running.some(j => x.text.startsWith(j.file.name)));
  if (n || work.length) {
    el('h3', inner, '', 'Running now');
    const top = el('div', inner, 'atable');
    const batch = jobs.filter(j => active(j) || j.at >= batchStart), over = batch.filter(j => !active(j)).length;
    if (batch.length > 1 && n) {
      const r = el('div', top, 'arow'); el('div', r, 'name', 'Queue: ' + over + ' of ' + batch.length + ' finished' + (paused ? ' (paused)' : ''));
      strip(r, Math.round(over / batch.length * 100), 'Queue progress');
    }
    running.forEach(j => jobRow(top, j));
    work.forEach(x => { processRow(top, x.text, 'Started ' + clock(x.at), 'running', x.at); strip(top.lastChild, percentIn(x.text), x.text); });
    if (!top.childElementCount) el('div', top, 'anone', paused ? 'The queue is paused.' : 'Waiting to start the next item.');
  }
  el('h3', inner, '', 'Downloads, offline saves and OCR');
  const t = table(['File', 'Type', 'Status', 'Updated', '']);
  const shown = jobs.filter(j => filter === 'all' || (filter === 'active' ? active(j) : j.status === filter)).filter(j => j.status !== 'running');
  if (!shown.length) el('div', t, 'anone', running.length ? 'Nothing else in this list.' : 'Nothing here. Downloads and offline saves appear when you start them.');
  shown.forEach(j => jobRow(t, j));
  el('h3', inner, '', 'Background processes');
  const p = table(['Process', 'Type', 'Status', 'Updated', '']);
  if (outbox.length) processRow(p, 'Account changes', outbox.length + ' waiting. ' + syncError, syncError ? 'failed' : 'running', 0, syncError && (() => { syncError = ''; pump(); }));
  if (typeof syncBox !== 'undefined' && syncBox.length) processRow(p, 'Bookmark sync', syncBox.length + ' change(s) waiting to sync.', $('sync').textContent ? 'failed' : 'running', 0, () => { peer = null; if (frame) frame.remove(); frame = null; syncMarks(); });
  procs.filter(x => x.ended).forEach(x => processRow(p, x.text || 'Background task', 'Started ' + clock(x.at), x.failed ? 'failed' : x.ended ? 'done' : 'running', x.ended || x.at));
  if (p.children.length === 1) el('div', p, 'anone', 'No finished processes yet.');
}
watch(); draw_();
})();
