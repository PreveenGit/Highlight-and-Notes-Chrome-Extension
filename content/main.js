// Wires everything together on the page: selection -> toolbar -> highlight,
// restoring saved highlights, and messages from the popup and keyboard shortcut.
(() => {
  const HL = globalThis.HL;
  if (HL.started) return;
  HL.started = true;

  const FAST_RETRY_MS = 10000; // retry restoring aggressively for this long after load
  const SLOW_RETRY_MS = 3000; // after that, at most this often
  const QUESTION_PROMPT = 'What do you want to find out?'; // question box title

  let settings = { ...HL.DEFAULT_SETTINGS };
  let currentHref = location.href;
  let unresolved = new Set(); // saved highlights not yet found on the page
  let fastUntil = 0;
  let lastAttempt = 0;
  let checkTimer = null;
  let pendingRange = null; // selection the "create" toolbar acts on
  let activeId = null; // highlight the "edit" toolbar acts on
  let editingField = 'note'; // what the toolbar's text box saves to: 'note', 'question' or 'tags'
  let rightClick = null; // the last one, { target, x, y }: which picture the menu was opened on

  init();

  async function init() {
    HL.toolbar.init(onToolbarAction);
    HL.store.onExternalChange(applyExternalChange);
    bindEvents();
    applySettings(await HL.getSettings());
    await loadPage();
  }

  // ---- On and off ----------------------------------------------------------

  // The popup's switch. Off means no toolbar (on a selection or a clicked highlight)
  // and no shortcut; saved highlights stay on the page, and the popup and library
  // still work. The practice in the welcome page and the guide is always on.
  function isOn() {
    return !!HL.demo || settings.enabled;
  }

  function applySettings(next) {
    const wasOn = isOn();
    settings = next;
    if (HL.reader) HL.reader.applySettings(settings.reader); // not in the guide
    document.documentElement.toggleAttribute('data-hl-off', !isOn()); // highlight.css: marks don't look clickable
    if (wasOn && !isOn()) {
      HL.toolbar.commitNote(); // keep what was being typed
      HL.toolbar.hide();
      HL.toolbar.hideCorner();
      pendingRange = null;
      activeId = null;
    } else if (pendingRange && !wantsToolbar(pendingRange)) {
      HL.toolbar.hide();
    }
  }

  // Whether selecting this text should bring up the toolbar (the popup's settings).
  // The shortcut, and clicking a highlight, work either way. Practice always has it.
  function wantsToolbar(range) {
    if (HL.demo) return true;
    return settings.showToolbar && (settings.toolbarInEditors || !HL.painter.inEditor(range.commonAncestorContainer));
  }

  // ---- Restoring ---------------------------------------------------------

  async function loadPage() {
    const highlights = await HL.store.open(location.href);
    unresolved = new Set(highlights.map((h) => h.id));
    fastUntil = Date.now() + FAST_RETRY_MS;
    restorePending();
  }

  function restorePending() {
    lastAttempt = Date.now();
    if (!unresolved.size || !document.body) return;
    const index = HL.anchor.buildIndex();
    const found = [];
    for (const h of HL.store.all()) {
      if (!unresolved.has(h.id)) continue;
      if (h.image) continue; // below
      const at = HL.anchor.locate(index, h);
      if (at) found.push({ h, at });
    }
    // Oldest first so overlapping highlights nest the way they were made.
    // The page text doesn't change while wrapping, but its text nodes do, so
    // re-index before each one.
    for (const { h, at } of found) {
      const range = HL.anchor.toRange(HL.anchor.buildIndex(), at.start, at.end);
      if (range && HL.marker.wrapRange(range, h.id, h.color).length) {
        unresolved.delete(h.id);
        if (h.bookmark) HL.marker.setBookmark(h.id);
        if (h.learn) HL.marker.setLearn(h.id, true);
        showNote(h);
      }
    }
    // Last, since a screenshot's place is measured from text that may just have been wrapped.
    const images = HL.store.all().filter((h) => h.image && unresolved.has(h.id));
    const now = images.length ? HL.anchor.buildIndex() : null;
    for (const h of images) if (HL.images.restore(h, now)) unresolved.delete(h.id);
  }

  // Runs (throttled) after DOM changes: handles SPA navigation, late-loading
  // content, and frameworks that re-render and drop our marks.
  function scheduleCheck() {
    if (checkTimer) return;
    checkTimer = setTimeout(() => {
      checkTimer = null;
      check();
    }, 400);
  }

  function check() {
    if (location.href !== currentHref) {
      onUrlChange();
      return;
    }
    if (HL.reader) HL.reader.refresh();
    for (const h of HL.store.all()) {
      if (!unresolved.has(h.id) && !HL.marker.exists(h.id)) {
        HL.marker.unwrap(h.id); // whatever is left of it, before it is put back whole
        unresolved.add(h.id);
        fastUntil = Date.now() + FAST_RETRY_MS;
      }
    }
    if (unresolved.size && (Date.now() < fastUntil || Date.now() - lastAttempt > SLOW_RETRY_MS)) {
      restorePending();
    }
  }

  async function onUrlChange() {
    currentHref = location.href;
    if (HL.pageKey(location.href) === HL.store.key()) return; // only the #hash changed
    HL.toolbar.hide();
    if (HL.reader) HL.reader.close({ stay: true });
    HL.marker.unwrapAll();
    await loadPage();
  }

  // ---- Creating and editing ----------------------------------------------

  function newId() {
    return 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // Returns the new highlight's id, or null if nothing could be highlighted.
  // `extra` is merged into the saved record ({ bookmark: true } for a bookmark,
  // { learn: true } for "learn more").
  function highlightRange(range, color, extra = {}) {
    if (!range || range.collapsed) return null;
    const index = HL.anchor.buildIndex();
    const anchor = HL.anchor.fromRange(index, range);
    if (!anchor) return null;
    // Wrap the trimmed text we are about to save, not the raw selection.
    const target = HL.anchor.toRange(index, anchor.position.start, anchor.position.end);
    // Display text for the popup and copying. The selection's text keeps the breaks the
    // browser renders between blocks and table cells, which the raw page text lacks.
    const sel = window.getSelection();
    const text = (sel.isCollapsed ? anchor.quote.exact : sel.toString()).replace(/\s+/g, ' ').trim();
    const id = newId();
    const rich = target && HL.capture(target, text || anchor.quote.exact); // read before the page is changed
    if (!target || !HL.marker.wrapRange(target, id, color).length) return null;
    if (extra.bookmark) HL.marker.setBookmark(id);
    if (extra.learn) HL.marker.setLearn(id, true);
    if (HL.painter.inEditor(sel.focusNode)) sel.collapseToEnd(); // keep the caret, to go on writing
    else sel.removeAllRanges();
    HL.store.add({ id, color, text: text || anchor.quote.exact, ...(rich ? { rich } : {}), ...anchor, createdAt: Date.now(), ...extra });
    return id;
  }

  // Bookmarks the selected line. A page has one bookmark, so the old one goes, but
  // only after the new one is wrapped: unwrapping merges text nodes, which would
  // break the selection's range.
  function bookmarkRange(range) {
    const id = highlightRange(range, 'yellow', { bookmark: true });
    if (!id) return null;
    const older = HL.store.all().filter((h) => h.bookmark && h.id !== id);
    older.forEach((h) => removeHighlight(h.id));
    return id;
  }

  function highlightSelection(color) {
    const range = selectedRange();
    return range ? highlightRange(range, color) : null;
  }

  // The note shortcut: highlights the selection and opens its note box, or opens the
  // note of the highlight whose toolbar is showing. A box that's already open stays.
  async function noteFromShortcut() {
    if (HL.toolbar.isEditingNote()) return false;
    const range = selectedRange();
    if (range) {
      pendingRange = range.cloneRange();
      activeId = null;
    } else if (!activeId || !HL.toolbar.isOpen()) {
      return false;
    }
    await openEditor('note');
    return HL.toolbar.isEditingNote();
  }

  // Saves the picture that was right-clicked, then shows its toolbar, to add a note or
  // topics while it's fresh. `src` is its address, from Chrome's menu.
  async function saveImage(src) {
    if (!isOn() || !src) return false;
    HL.toolbar.commitNote();
    HL.toolbar.hide();
    const el = HL.images.clicked(src, rightClick);
    const known = HL.images.idOf(el);
    if (known && HL.store.get(known)) return showImageToolbar(known);

    const key = HL.store.key();
    const where = pointRect(rightClick || { x: window.innerWidth / 2, y: window.innerHeight / 2 });
    const waiting = setTimeout(() => HL.toolbar.showMessage(where, 'Saving image…', { stay: true }), 400);
    const picture = await HL.images.read(src, el, () => {
      clearTimeout(waiting);
      return captureTab();
    });
    const id = newId();
    const kept = await keepPicture(id, picture);
    clearTimeout(waiting);
    // The page may have moved on, or a note box been opened, while the picture was read.
    if (key !== HL.store.key()) return false;
    const busy = HL.toolbar.isEditingNote();
    if (!kept) {
      if (!busy) HL.toolbar.showMessage(where, "Couldn't save this image.");
      return false;
    }
    const at = el ? HL.anchor.offsetOf(HL.anchor.buildIndex(), el) : null;
    const highlight = {
      id,
      color: settings.defaultColor,
      text: el ? HL.images.labelOf(el) : '',
      image: { src: HL.images.addressOf(src), width: picture.width, height: picture.height },
      ...(at === null ? {} : { position: { start: at, end: at } }),
      createdAt: Date.now()
    };
    HL.store.add(highlight);
    if (el && el.isConnected) HL.images.mark(highlight, el);
    else unresolved.add(id);
    if (!busy && !showImageToolbar(id)) HL.toolbar.showMessage(where, 'Image saved to your library.');
    return true;
  }

  // Lets the user drag over a part of the page and saves a picture of it, then shows its
  // toolbar. Not in the guide, where nothing is saved.
  async function saveArea() {
    if (!isOn() || HL.demo || HL.area.isPicking()) return false;
    HL.toolbar.commitNote();
    hideOurs();
    const box = await HL.area.pick();
    if (!box) return false;
    const key = HL.store.key();
    const { anchor, area, text } = HL.area.describe(box);
    const picture = await HL.images.cut(box, captureTab, true);
    const id = newId();
    const kept = await keepPicture(id, picture);
    if (key !== HL.store.key()) return false; // the page moved on
    const middle = pointRect({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    if (!kept) {
      HL.toolbar.showMessage(middle, "Couldn't save this screenshot. Please try again.");
      return false;
    }
    const highlight = {
      id,
      color: settings.defaultColor,
      text,
      image: { src: '', width: picture.width, height: picture.height, area },
      ...(anchor || {}),
      createdAt: Date.now()
    };
    HL.store.add(highlight);
    if (!HL.images.restore(highlight, HL.anchor.buildIndex())) unresolved.add(id);
    if (showImageToolbar(id)) HL.images.flash(id, { scroll: false });
    else HL.toolbar.showMessage(middle, 'Screenshot saved to your library.');
    return true;
  }

  // A screenshot of the tab, as a data: address, without anything of ours on top.
  async function captureTab() {
    hideOurs();
    // Until it's off the screen. Chrome can hold back the next frame, so don't wait for that forever.
    await new Promise((resolve) => {
      requestAnimationFrame(() => setTimeout(resolve, 50));
      setTimeout(resolve, 500);
    });
    const shot = await askWorker({ type: HL.MSG.CAPTURE_TAB });
    return shot && shot.data;
  }

  function hideOurs() {
    HL.toolbar.hide();
    HL.toolbar.hideCorner();
    HL.toolbar.endFrame();
  }

  // Keeps the copy of a saved image, { blob } (see HL.images.read), in the extension's storage.
  async function keepPicture(id, picture) {
    if (!picture) return false;
    const answer = await askWorker({ type: HL.MSG.PUT_PICTURE, id, data: await HL.pictures.toDataUrl(picture.blob) });
    return !!answer && answer.ok;
  }

  // The toolbar for a saved image, at its corner. False when that can't be seen.
  function showImageToolbar(id) {
    const saved = HL.store.get(id);
    const rect = HL.images.cornerOf(id);
    if (!saved || !rect) return false;
    showEditToolbar({ id, color: saved.color, rect });
    return true;
  }

  // Asks background.js, which can do what a page's script can't. null when it can't be
  // reached: after the extension was updated, until the page is reloaded.
  async function askWorker(msg) {
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch {
      return null;
    }
  }

  function removeHighlight(id) {
    HL.store.remove(id);
    unresolved.delete(id);
    HL.marker.unwrap(id);
  }

  function clearPage() {
    HL.store.clear();
    unresolved.clear();
    HL.marker.unwrapAll();
  }

  function recolor(id, color) {
    HL.store.update(id, { color });
    HL.marker.recolor(id, color);
  }

  // The note badge (a real note only) and the hover text (note, question, learned).
  function showNote(h) {
    HL.marker.setNote(h.id, HL.noteOf(h), HL.tooltipOf(h));
  }

  // Saves the toolbar text box to the highlight's note, Learn more question or topics.
  function saveField(id, field, text) {
    const saved = HL.store.get(id);
    if (!saved) return;
    if (field === 'tags') {
      const tags = HL.parseTags(text);
      if (tags.join() === HL.tagsOf(saved).join()) return;
      HL.store.setTags(id, tags);
      showNote(HL.store.get(id));
      return;
    }
    const read = field === 'question' ? HL.questionOf : HL.noteOf;
    if (read(saved) === String(text || '').trim()) return;
    if (field === 'question') HL.store.setQuestion(id, text);
    else HL.store.setNote(id, text);
    showNote(HL.store.get(id));
  }

  // Moves a highlight on the Learn more track: 'learn', 'learned' (Got it) or 'none'.
  function setLearnState(id, state) {
    HL.store.setLearnState(id, state);
    HL.marker.setLearn(id, state === 'learn');
    const saved = HL.store.get(id);
    if (saved) showNote(saved);
  }

  // "Learn more" from the toolbar. On a selection: highlight it (default color) to
  // learn and ask the question. On a clicked highlight: mark it and ask (or edit) the
  // question; if it is already marked, "Got it" moves it to Learned.
  // Returns true when the question box is now open (so activeId must be kept).
  function toggleLearn() {
    if (!activeId) {
      activeId = highlightRange(pendingRange, settings.defaultColor, { learn: true });
      pendingRange = null;
      if (!activeId) return false;
      openEditor('question');
      return true;
    }
    const saved = HL.store.get(activeId);
    if (!saved) return false;
    if (saved.learn) {
      setLearnState(activeId, 'learned');
      return false;
    }
    setLearnState(activeId, 'learn');
    openEditor('question');
    return true;
  }

  // Topics used on any page, most used first, to suggest in the topics box.
  async function topicSuggestions() {
    const counts = new Map();
    const add = (h) => HL.tagsOf(h).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
    try {
      const all = await chrome.storage.local.get(null);
      for (const [key, page] of Object.entries(all)) {
        if (key === HL.store.key() || !key.startsWith(HL.PAGE_KEY_PREFIX) || !page || !Array.isArray(page.highlights)) continue;
        page.highlights.forEach(add);
      }
    } catch {
      // No suggestions from other pages; this page's own still count.
    }
    HL.store.all().forEach(add); // this page from memory: newer than storage
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag]) => tag);
  }

  // Opens the toolbar's text box for the note, the Learn more question or the
  // topics of the clicked highlight, or first highlights the selection (in the
  // default color) when the toolbar was shown for one.
  async function openEditor(field = 'note') {
    if (!activeId) {
      activeId = highlightRange(pendingRange, settings.defaultColor);
      pendingRange = null;
    }
    if (!activeId || !HL.marker.rectOf(activeId)) {
      activeId = null;
      HL.toolbar.hide();
      return;
    }
    const id = activeId;
    const suggestions = field === 'tags' ? await topicSuggestions() : [];
    if (activeId !== id) return; // the toolbar moved on while topics were read
    editingField = field;
    const saved = HL.store.get(activeId);
    const rect = HL.marker.rectOf(activeId);
    if (!saved || !rect) {
      HL.toolbar.hide(); // removed meanwhile
      return;
    }
    // The box shows the passage it's about, in its highlight color.
    const passage = { quote: saved.text, color: saved.bookmark ? '#8ab4f8' : HL.colorValue(saved.color) };
    HL.toolbar.showNote(
      rect,
      field === 'question'
        ? { ...passage, text: HL.questionOf(saved), placeholder: 'Write your question…', title: QUESTION_PROMPT, kind: 'question' }
        : field === 'tags'
          ? { ...passage, text: HL.tagsOf(saved).join(', '), placeholder: 'e.g. biology, memory', title: HL.tagsOf(saved).length ? 'Edit topics' : 'Add topics', kind: 'tags', suggestions }
          : { ...passage, text: HL.noteOf(saved), placeholder: 'Write your note…', title: HL.noteOf(saved) ? 'Edit note' : 'Add a note', kind: 'note' }
    );
  }

  // Highlights changed outside this tab (the library, the popup in another tab,
  // an import, or the same page open twice).
  function applyExternalChange({ added, removed, recolored, noted, flagged }) {
    for (const h of removed) {
      unresolved.delete(h.id);
      HL.marker.unwrap(h.id);
      if (h.id === activeId) HL.toolbar.hide();
    }
    for (const h of recolored) if (!h.bookmark) HL.marker.recolor(h.id, h.color);
    for (const h of noted) showNote(h);
    for (const h of flagged) {
      HL.marker.setLearn(h.id, !!h.learn);
      showNote(h);
    }
    if (added.length) {
      added.forEach((h) => unresolved.add(h.id));
      fastUntil = Date.now() + FAST_RETRY_MS;
      restorePending();
    }
  }

  function rememberColor(color) {
    if (settings.defaultColor !== color) {
      settings.defaultColor = color;
      if (!HL.demo) HL.setSettings({ defaultColor: color }); // practice saves nothing
    }
  }

  // `value` is the color for "color" and the typed text for "note-save".
  function onToolbarAction(action, value) {
    if (action === 'note' || action === 'question' || action === 'tags') {
      openEditor(action); // keeps activeId for the editor's Save
      return;
    }
    if (action === 'learn' && toggleLearn()) return; // question box open: keep activeId
    if (action === 'color') {
      if (!HL.isColor(value)) return;
      if (activeId) recolor(activeId, value);
      else highlightRange(pendingRange, value);
      rememberColor(value);
    } else if (action === 'bookmark' && !activeId) {
      bookmarkRange(pendingRange);
    } else if (action === 'note-save' && activeId) {
      saveField(activeId, editingField, value);
    } else if (action === 'copy' && activeId) {
      const saved = HL.store.get(activeId);
      if (saved) copyToClipboard(HL.rich.forClipboard(saved));
    } else if (action === 'delete' && activeId) {
      removeHighlight(activeId);
    }
    pendingRange = null;
    activeId = null;
    HL.toolbar.hide();
  }

  // Copies the text, and its formatting for apps that take it (`html`, if any).
  async function copyToClipboard({ text, html }) {
    try {
      await HL.copy(text, html);
    } catch {
      // Clipboard API needs a secure context; fall back for plain http pages.
      const onCopy = (e) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        e.clipboardData.setData('text/plain', text);
        if (html) e.clipboardData.setData('text/html', html);
      };
      document.addEventListener('copy', onCopy, true);
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position: fixed; opacity: 0;';
      document.body.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      document.removeEventListener('copy', onCopy, true);
    }
  }

  // ---- Selection and toolbar ---------------------------------------------

  // The current selection, if it is something we can highlight. Not in text boxes:
  // nothing can be drawn over part of their text.
  function selectedRange() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const active = document.activeElement;
    if (active && active.matches('input, textarea, select')) return null;
    const range = sel.getRangeAt(0);
    if (!range.toString().trim()) return null;
    // The welcome page and the guide only allow it in their practice article.
    const root = HL.demoRoot && HL.demoRoot();
    if (root && !root.contains(range.commonAncestorContainer)) return null;
    return range;
  }

  function showCreateToolbar(fallbackPoint) {
    const range = selectedRange();
    if (!range || !isOn() || !wantsToolbar(range)) return false;
    pendingRange = range.cloneRange();
    activeId = null;
    // Sit above the first selected line; the bounding box of a multi-line
    // selection can span whole blocks and put the toolbar far from the text.
    // In an editor, sit below the last line if it fits: many show their own
    // formatting menu above the selection.
    const below = HL.painter.inEditor(range.commonAncestorContainer);
    const lines = Array.from(range.getClientRects()).filter((r) => r.width && r.height);
    const last = lines[lines.length - 1];
    let rect = lines[0] || (fallbackPoint && pointRect(fallbackPoint));
    if (!rect) return false;
    if (below && last) rect = { top: rect.top, bottom: last.bottom, left: last.left, width: last.width };
    HL.toolbar.show(rect, { mode: 'create', color: settings.defaultColor, colors: HL.palette(settings), below });
    return true;
  }

  // For a clicked highlight (see HL.marker.at).
  function showEditToolbar({ id, color, rect }) {
    activeId = id;
    pendingRange = null;
    const saved = HL.store.get(activeId);
    // A custom color removed from the palette still shows for highlights that use it.
    const colors = HL.palette(settings);
    if (HL.isColor(color) && !colors.includes(color)) colors.push(color);
    HL.toolbar.show(rect, {
      mode: 'edit',
      color,
      colors,
      hasNote: !!HL.noteOf(saved),
      hasTags: HL.tagsOf(saved).length > 0,
      bookmark: !!(saved && saved.bookmark),
      learn: !!(saved && saved.learn),
      hasQuestion: !!HL.questionOf(saved),
      image: !!(saved && saved.image)
    });
  }

  function pointRect({ x, y }) {
    return { top: y, bottom: y, left: x, right: x, width: 0, height: 0 };
  }

  function onMouseUp(e) {
    if (e.button !== 0 || HL.toolbar.owns(e)) return;
    // Let the browser finish updating the selection first.
    setTimeout(() => {
      if (showCreateToolbar({ x: e.clientX, y: e.clientY })) return;
      const hit = isOn() && window.getSelection().isCollapsed ? HL.marker.at(e.target, e.clientX, e.clientY) : null;
      if (hit) showEditToolbar(hit);
      else HL.toolbar.hide();
    });
  }

  function onKeyUp(e) {
    if (HL.toolbar.owns(e)) return; // typing in the note editor
    if (e.key === 'Shift' || e.shiftKey) {
      if (!showCreateToolbar()) HL.toolbar.hide();
    }
  }

  // Typing in an editor changes the text the toolbar was shown for. Modifier keys and
  // Shift+arrow (selecting) don't count.
  function isTyping(e) {
    if (!(e.target instanceof HTMLElement) || !e.target.isContentEditable) return false;
    return !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !(e.shiftKey && e.key.length > 1);
  }

  // A saved image shows its button while the mouse is over it. A click on the picture
  // itself stays the page's: it often opens a link or a bigger version.
  function onPointerOver(e) {
    if (HL.toolbar.owns(e)) return;
    const id = isOn() && HL.images.any() ? HL.images.at(e.clientX, e.clientY) : null;
    const saved = id && HL.store.get(id);
    const rect = saved && HL.images.cornerOf(id);
    if (!rect) {
      HL.toolbar.hideCorner();
      return;
    }
    const { area } = saved.image;
    HL.toolbar.showCorner(
      rect,
      {
        color: saved.color,
        label: HL.tooltipOf(saved) || `Saved ${area ? 'screenshot' : 'image'}: add a note, topics or a color`,
        box: area ? () => HL.images.boxOf(id) : null
      },
      () => showImageToolbar(id)
    );
  }

  // A screenshot's edges aren't those of an element, so there the mouse has to be followed.
  let lastMove = 0;
  function onPointerMove(e) {
    if (e.timeStamp - lastMove < 80 || !HL.images.anyArea()) return;
    lastMove = e.timeStamp;
    onPointerOver(e);
  }

  function bindEvents() {
    document.addEventListener('mouseup', onMouseUp, true);
    document.addEventListener('pointerover', onPointerOver, { capture: true, passive: true });
    document.addEventListener('pointermove', onPointerMove, { capture: true, passive: true });
    document.documentElement.addEventListener('pointerleave', () => HL.toolbar.hideCorner());
    document.addEventListener(
      'contextmenu',
      (e) => {
        rightClick = { target: e.composedPath()[0], x: e.clientX, y: e.clientY };
      },
      true
    );
    // Pictures that load late or get swapped don't show up as changes to the page.
    document.addEventListener(
      'load',
      (e) => {
        if (e.target instanceof HTMLImageElement && HL.store.all().some((h) => h.image)) scheduleCheck();
      },
      true
    );
    document.addEventListener('keyup', onKeyUp, true);
    document.addEventListener(
      'mousedown',
      (e) => {
        if (HL.toolbar.owns(e)) return;
        // Clicking away from the note editor keeps what was typed.
        if (HL.toolbar.isEditingNote()) HL.toolbar.commitNote();
        else HL.toolbar.hide();
      },
      true
    );
    document.addEventListener(
      'keydown',
      (e) => {
        // The note editor handles its own Escape (cancel).
        if (!HL.toolbar.owns(e) && (e.key === 'Escape' || isTyping(e))) HL.toolbar.hide();
      },
      true
    );
    // The note editor stays open on scroll and resize so typing isn't lost.
    const hideUnlessEditing = () => {
      HL.toolbar.hideCorner();
      if (!HL.toolbar.isEditingNote()) HL.toolbar.hide();
    };
    window.addEventListener('scroll', hideUnlessEditing, { capture: true, passive: true });
    window.addEventListener('resize', hideUnlessEditing);
    window.addEventListener('popstate', scheduleCheck);

    if (document.body) {
      new MutationObserver(scheduleCheck).observe(document.body, { childList: true, subtree: true, characterData: true });
    }

    chrome.storage.onChanged.addListener((changes, area) => {
      const change = changes[HL.SETTINGS_KEY];
      if (area !== 'local' || !change) return;
      applySettings(HL.cleanSettings(change.newValue));
    });

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      // Meant for background.js. The guide runs this script as well and gets them too, and
      // the first answer counts.
      if (msg && HL.WORKER_MSGS.includes(msg.type)) return false;
      Promise.resolve()
        .then(() => handleMessage(msg))
        .then(sendResponse, (err) => sendResponse({ error: String(err) }));
      return true; // respond asynchronously
    });
  }

  // ---- Messages from the popup / keyboard shortcut -----------------------

  function handleMessage(msg) {
    switch (msg && msg.type) {
      case HL.MSG.HIGHLIGHT_SELECTION:
        if (!isOn()) return { ok: false };
        HL.toolbar.commitNote();
        HL.toolbar.hide();
        return { ok: !!highlightSelection(settings.defaultColor) };
      case HL.MSG.ADD_NOTE:
        return isOn() ? noteFromShortcut().then((ok) => ({ ok })) : { ok: false };
      case HL.MSG.SAVE_IMAGE:
        return saveImage(msg.src).then((ok) => ({ ok }));
      case HL.MSG.SAVE_AREA:
        saveArea(); // answers right away: choosing can take a while
        return { ok: isOn() };
      case HL.MSG.LIST:
        return { title: document.title, url: location.href, highlights: listHighlights(), reader: !!HL.reader && HL.reader.isOpen() };
      case HL.MSG.SCROLL_TO:
        if (HL.reader && !HL.reader.shows(msg.id)) HL.reader.close(); // it's on a part the reader leaves out
        return { ok: HL.marker.flash(msg.id) };
      case HL.MSG.READER:
        HL.toolbar.commitNote();
        HL.toolbar.hide();
        return { ok: !!HL.reader && HL.reader.toggle() };
      case HL.MSG.DELETE:
        removeHighlight(msg.id);
        return { ok: true };
      case HL.MSG.CLEAR:
        clearPage();
        return { ok: true };
      case HL.MSG.SET_LEARN:
        if (!HL.store.get(msg.id) || !['learn', 'learned', 'none'].includes(msg.state)) return { ok: false };
        setLearnState(msg.id, msg.state);
        return { ok: true };
      default:
        return undefined;
    }
  }

  // Highlights in page order; ones not found on the page go last.
  function listHighlights() {
    const items = HL.store.all().map((h) => ({ h, start: HL.marker.startOf(h.id) }));
    items.sort((a, b) => {
      if (a.start && b.start) return a.start.compareBoundaryPoints(Range.START_TO_START, b.start);
      if (a.start || b.start) return a.start ? -1 : 1;
      return a.h.createdAt - b.h.createdAt;
    });
    return items.map(({ h, start }) => ({
      id: h.id,
      color: h.color,
      text: h.text,
      rich: h.rich,
      image: h.image,
      note: HL.noteOf(h) || undefined,
      bookmark: h.bookmark || undefined,
      learn: h.learn || undefined,
      learnedAt: HL.learnStateOf(h) === 'learned' ? h.learnedAt : undefined,
      question: HL.questionOf(h) || undefined,
      answer: HL.answerOf(h) || undefined,
      tags: HL.tagsOf(h).length ? HL.tagsOf(h) : undefined,
      createdAt: h.createdAt,
      found: !!start
    }));
  }
})();
