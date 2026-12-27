// Floating toolbar shown next to selected text (pick a color, add a note or topics,
// bookmark the line, or mark it to learn more) or a clicked highlight (recolor, note,
// topics, learn more / got it, copy, delete). It also hosts the note editor, and the
// button on a saved image that opens the toolbar for it.
// It lives in a closed Shadow DOM so page CSS can't reach it.
(() => {
  const HL = globalThis.HL;

  const ICONS = {
    bookmark: 'M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z',
    learn: 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    pen: 'M22 24H2v-4h20v4zM13.06 5.19l3.75 3.75L7.75 18H4v-3.75l9.06-9.06zm4.82 2.68-3.75-3.75 1.83-1.83a.996.996 0 0 1 1.41 0l2.34 2.34c.39.39.39 1.02 0 1.41l-1.83 1.83z',
    question:
      'M11 18h2v-2h-2v2zm1-16C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 1.79-4 4h2c0-1.1.9-2 2-2s2 .9 2 2c0 2-3 1.75-3 5h2c0-2.25 3-2.5 3-5 0-2.21-1.79-4-4-4z',
    note: 'M21.99 4c0-1.1-.89-2-1.99-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14l4 4-.01-18zM18 14H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z',
    copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
    delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    tag: 'M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z'
  };

  // A dark, frosted pill that reads well on light and dark pages. Icon buttons get
  // a quick label on hover (data-tip), shown on the side away from the text.
  const CSS = `
    :host { all: initial; }
    .bar {
      --shift: 6px;
      position: fixed;
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 5px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 999px;
      background: rgba(28, 29, 32, 0.9);
      -webkit-backdrop-filter: blur(14px) saturate(160%);
      backdrop-filter: blur(14px) saturate(160%);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28), 0 2px 6px rgba(0, 0, 0, 0.22);
      color: #e8eaed;
      font: 12px/1 system-ui, -apple-system, 'Segoe UI', sans-serif;
      user-select: none;
      animation: hl-in 0.14s ease-out;
    }
    .bar[data-side='below'] { --shift: -6px; }
    .bar[hidden] { display: none; }
    @keyframes hl-in {
      from { opacity: 0; transform: translateY(var(--shift)) scale(0.97); }
    }
    /* The note box: blue for a note, purple for a Learn more question, teal for topics. */
    .bar.note-mode {
      --accent: #8ab4f8;
      --accent-soft: rgba(138, 180, 248, 0.16);
      flex-direction: column;
      align-items: stretch;
      gap: 10px;
      width: 312px;
      padding: 12px;
      border-radius: 18px;
      background: rgba(28, 29, 32, 0.94);
    }
    .bar.note-mode.question {
      --accent: #d7aefb;
      --accent-soft: rgba(215, 174, 251, 0.16);
    }
    .bar.note-mode.tags {
      --accent: #78d9ec;
      --accent-soft: rgba(120, 217, 236, 0.16);
    }
    button { all: unset; box-sizing: border-box; cursor: pointer; }
    button:focus-visible { outline: 2px solid #8ab4f8; outline-offset: 2px; }
    /* On a saved image, while the mouse is over it: a round button in its top left corner. */
    .corner {
      position: fixed;
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
      background: rgba(28, 29, 32, 0.92);
      box-shadow: 0 0 0 2px var(--color), 0 2px 10px rgba(0, 0, 0, 0.35);
      color: var(--color);
      transition: transform 0.12s ease-out;
    }
    .corner[hidden], .frame[hidden] { display: none; }
    /* Where a screenshot was taken: shown while the mouse is on its button, and to point it out. */
    .frame {
      position: fixed;
      border-radius: 4px;
      box-shadow: 0 0 0 3px var(--color), 0 0 0 4.5px rgba(0, 0, 0, 0.45);
      pointer-events: none;
    }
    .frame.flash { animation: hl-frame 0.6s ease-in-out 3; }
    @keyframes hl-frame { 50% { box-shadow: 0 0 0 6px #ff6d00, 0 0 0 7.5px rgba(0, 0, 0, 0.45); } }
    .corner:hover { transform: scale(1.1); }
    .corner svg { width: 16px; height: 16px; fill: currentColor; }
    .bar.message { padding: 9px 14px; color: #f1f3f4; font: 500 13px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif; }
    .swatch {
      width: 20px;
      height: 20px;
      margin: 0 3px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.18);
      transition: transform 0.12s ease-out, box-shadow 0.12s;
    }
    .swatch:first-child { margin-left: 5px; }
    .swatch:hover { transform: scale(1.18); }
    .swatch:active { transform: scale(0.94); }
    .swatch.active { box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.18), 0 0 0 2px rgba(28, 29, 32, 0.9), 0 0 0 4px #fff; }
    .sep { width: 1px; height: 20px; margin: 0 5px; background: rgba(255, 255, 255, 0.14); }
    .icon {
      position: relative;
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      color: #e8eaed;
      transition: background-color 0.12s, transform 0.12s ease-out;
    }
    .icon:hover { background: rgba(255, 255, 255, 0.12); }
    .icon:active { transform: scale(0.9); }
    .icon.on { color: #fdd663; }
    .icon[data-action='bookmark'] { color: #8ab4f8; }
    .icon[data-action='learn'],
    .icon[data-action='question'] { color: #d7aefb; }
    .icon[data-action='tags'] { color: #78d9ec; }
    .note-head { display: flex; align-items: center; gap: 10px; }
    .note-tile {
      display: grid;
      place-items: center;
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: 9px;
      background: var(--accent-soft);
      color: var(--accent);
    }
    .note-tile svg { width: 16px; height: 16px; fill: currentColor; }
    .note-title {
      flex: 1;
      min-width: 0;
      color: #f1f3f4;
      font: 650 13px/1.2 system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    .note-close {
      display: grid;
      place-items: center;
      flex: none;
      width: 28px;
      height: 28px;
      border-radius: 50%;
      color: #9aa0a6;
      transition: background-color 0.12s, color 0.12s;
    }
    .note-close:hover { background: rgba(255, 255, 255, 0.1); color: #e8eaed; }
    .note-close svg { width: 16px; height: 16px; fill: currentColor; }
    /* The highlighted passage the note is about, with its color. */
    .note-quote {
      display: -webkit-box;
      overflow: hidden;
      padding: 7px 10px 7px 13px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.05);
      box-shadow: inset 3px 0 0 var(--hl, #fff176);
      color: #bdc1c6;
      font: italic 12px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif;
      word-break: break-word;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }
    kbd {
      display: inline-block;
      min-width: 16px;
      margin: 0 1px;
      padding: 1px 5px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-bottom-width: 2px;
      border-radius: 5px;
      background: rgba(255, 255, 255, 0.06);
      color: #bdc1c6;
      font: 600 10px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif;
      text-align: center;
    }
    .icon[data-action='delete']:hover { color: #f28b82; background: rgba(242, 139, 130, 0.14); }
    .icon svg { width: 18px; height: 18px; fill: currentColor; }
    .icon::after {
      content: attr(data-tip);
      position: absolute;
      left: 50%;
      bottom: calc(100% + 12px);
      padding: 6px 9px;
      border-radius: 7px;
      background: #0f1012;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
      color: #fff;
      font: 500 11px/1.2 system-ui, -apple-system, 'Segoe UI', sans-serif;
      white-space: nowrap;
      opacity: 0;
      transform: translate(-50%, 3px);
      transition: opacity 0.12s, transform 0.12s;
      pointer-events: none;
    }
    .bar[data-side='below'] .icon::after { bottom: auto; top: calc(100% + 12px); transform: translate(-50%, -3px); }
    .icon:last-child::after { left: auto; right: 0; transform: translateY(3px); }
    .bar[data-side='below'] .icon:last-child::after { transform: translateY(-3px); }
    .icon:hover::after,
    .icon:focus-visible::after { opacity: 1; transform: translate(-50%, 0); transition-delay: 0.3s; }
    .icon:last-child:hover::after,
    .icon:last-child:focus-visible::after { transform: none; }
    /* Grows with the text (see grow() below), up to max-height. */
    textarea {
      all: unset;
      box-sizing: border-box;
      display: block;
      width: 100%;
      min-height: 76px;
      max-height: 220px;
      padding: 10px 12px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      color: #f1f3f4;
      font: 13.5px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif;
      white-space: pre-wrap;
      overflow-wrap: break-word;
      overflow-y: auto;
      resize: none;
      cursor: text;
      user-select: text;
      transition: border-color 0.12s, box-shadow 0.12s, background-color 0.12s;
    }
    textarea::placeholder { color: #80868b; }
    .bar.tags textarea { min-height: 42px; }
    /* Topics already in use elsewhere, most used first: click to add one. */
    .suggest { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .suggest-label { margin-right: 2px; color: #9aa0a6; font-size: 11px; }
    .chip {
      padding: 4px 9px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      font: 600 11.5px/1.2 system-ui, -apple-system, 'Segoe UI', sans-serif;
      transition: background-color 0.12s, transform 0.12s ease-out;
    }
    .chip:hover { background: rgba(120, 217, 236, 0.28); }
    .chip:active { transform: scale(0.95); }
    .chip[hidden], .suggest[hidden] { display: none; }
    textarea:focus { border-color: var(--accent); background: rgba(255, 255, 255, 0.07); box-shadow: 0 0 0 3px var(--accent-soft); }
    .row { display: flex; align-items: center; gap: 8px; }
    .hint { flex: 1; padding-left: 2px; color: #80868b; font-size: 11px; line-height: 1.6; white-space: nowrap; }
    .text-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 7px 14px;
      border-radius: 999px;
      color: #e8eaed;
      font-weight: 650;
      transition: background-color 0.12s, transform 0.12s ease-out, filter 0.12s;
    }
    .text-btn:hover { background: rgba(255, 255, 255, 0.12); }
    .text-btn:active { transform: scale(0.96); }
    .text-btn.primary { padding-left: 11px; background: var(--accent); color: #1c1d20; }
    .text-btn.primary:hover { background: var(--accent); filter: brightness(1.08); }
    .text-btn svg { width: 15px; height: 15px; fill: currentColor; }
    @media (prefers-reduced-motion: reduce) {
      .bar, .swatch, .icon, .icon::after, .text-btn, textarea, .note-close, .chip, .corner, .frame.flash { animation: none; transition: none; }
    }
  `;

  let host = null;
  let bar = null;
  let corner = null; // the button on a saved image
  let onCorner = () => {};
  let frame = null; // the outline of a screenshot's place
  let cornerFrame = null; // () => the box to outline while the mouse is on the button, or null
  let flashing = 0; // counts the flashes: a new one ends the one before
  let messageTimer = null;
  let noteArea = null; // the note editor's textarea while it is open
  let noteKind = 'note'; // 'note', 'question' or 'tags'
  let syncChips = () => {}; // hides suggestion chips already in the topics box
  let onNoteInput = () => {}; // grows the open text box and updates its chips
  let onAction = () => {};

  function init(callback) {
    onAction = callback;
  }

  function ensure() {
    if (host && host.isConnected) return;
    host = document.createElement('hl-toolbar');
    host.style.cssText = 'all: initial !important; position: fixed !important; top: 0 !important; left: 0 !important; z-index: 2147483647 !important;';
    const root = host.attachShadow({ mode: 'closed' });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet]; // not blocked by a page's style-src CSP
    } catch {
      const style = document.createElement('style');
      style.textContent = CSS;
      root.append(style);
    }
    bar = document.createElement('div');
    bar.className = 'bar';
    bar.hidden = true;
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Highlight');
    // Keep the page selection alive while clicking toolbar buttons. The note box
    // still needs the default action to take focus and place the caret.
    bar.addEventListener('mousedown', (e) => {
      if (!(e.target instanceof HTMLTextAreaElement)) e.preventDefault();
    });
    bar.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const action = button.dataset.action;
      if (action === 'tag-suggest') return addTag(button.dataset.tag);
      onAction(action, action === 'note-save' ? noteValue() : button.dataset.color);
    });
    corner = button('image', '');
    corner.className = 'corner';
    corner.hidden = true;
    corner.append(svgIcon('pen'));
    corner.addEventListener('mousedown', (e) => e.preventDefault());
    corner.addEventListener('click', () => onCorner());
    corner.addEventListener('pointerenter', () => {
      if (cornerFrame && !frame.classList.contains('flash')) outline(cornerFrame(), corner.style.getPropertyValue('--color'));
    });
    corner.addEventListener('pointerleave', endHover);
    frame = document.createElement('div');
    frame.className = 'frame';
    frame.hidden = true;
    root.append(frame, corner, bar);
    document.documentElement.append(host);
  }

  // mode "create": color swatches, plus note, topics, bookmark and learn-more buttons
  //   for the current selection.
  // mode "edit": swatches to recolor plus note, topics, learn more / got it, copy and
  //   delete for a clicked highlight. A clicked bookmark has no color, so no swatches.
  //   A saved image (`image`) has no copy button: Chrome's own menu copies pictures.
  // `colors` is the palette to offer: built-in names and the user's custom "#rrggbb".
  // `below` puts the toolbar under `rect` when there is room, instead of above it.
  function show(rect, { mode, color, colors = HL.COLOR_NAMES, hasNote = false, hasTags = false, bookmark = false, learn = false, hasQuestion = false, image = false, below = false }) {
    ensure();
    clearTimeout(messageTimer);
    noteArea = null;
    bar.className = 'bar';
    bar.replaceChildren();
    if (!(mode === 'edit' && bookmark)) {
      for (const name of colors) {
        const swatch = button('color', `${mode === 'edit' ? 'Change to' : 'Highlight'} ${HL.colorLabel(name)}`);
        swatch.className = 'swatch' + (mode === 'edit' && name === color ? ' active' : '');
        swatch.dataset.color = name;
        swatch.style.background = HL.colorValue(name);
        bar.append(swatch);
      }
      const sep = document.createElement('span');
      sep.className = 'sep';
      bar.append(sep);
    }
    if (mode === 'edit') {
      const note = iconButton('note', hasNote ? 'Edit note' : 'Add note');
      note.classList.toggle('on', hasNote);
      bar.append(
        note,
        iconButton('tags', hasTags ? 'Edit topics' : 'Add topics', 'tag'),
        ...(learn
          ? [
              iconButton('question', hasQuestion ? 'Edit your question' : 'Add your question'),
              iconButton('learn', 'Got it: move to Learned', 'check')
            ]
          : [iconButton('learn', 'Mark to learn more')]),
        ...(image ? [] : [iconButton('copy', 'Copy text')]),
        iconButton('delete', bookmark ? 'Remove bookmark' : image ? 'Remove from your library' : 'Remove highlight')
      );
    } else {
      bar.append(
        iconButton('note', 'Highlight and add a note'),
        iconButton('tags', 'Highlight and add topics', 'tag'),
        iconButton('bookmark', 'Bookmark this line (one per page)'),
        iconButton('learn', 'Highlight to learn more')
      );
    }
    bar.hidden = false;
    place(rect, below);
  }

  // A few words in the toolbar's place, like "Couldn't save this image.": gone after a
  // moment, unless it's to stay until the next thing shows (`stay`).
  function showMessage(rect, text, { stay = false } = {}) {
    hide();
    ensure();
    bar.className = 'bar message';
    bar.replaceChildren(text);
    bar.hidden = false;
    place(rect);
    if (!stay) messageTimer = setTimeout(hide, 4000);
  }

  // The button on a saved image, at `rect`, with its color and hover text. `box` gives the
  // place to outline while the mouse is on the button, for a screenshot.
  function showCorner(rect, { color, label, box = null }, onClick) {
    ensure();
    onCorner = onClick;
    cornerFrame = box;
    corner.style.setProperty('--color', HL.colorValue(color));
    corner.style.left = `${rect.left}px`;
    corner.style.top = `${rect.top}px`;
    corner.title = label;
    corner.setAttribute('aria-label', label);
    corner.hidden = false;
  }

  function hideCorner() {
    if (!corner || corner.hidden) return;
    corner.hidden = true;
    endHover();
  }

  // The outline from hovering goes; one that's pointing something out stays its two seconds.
  function endHover() {
    if (!frame.classList.contains('flash')) endFrame();
  }

  function outline(box, color) {
    frame.hidden = !box;
    if (!box) return;
    frame.style.setProperty('--color', color);
    for (const side of ['left', 'top', 'width', 'height']) frame.style[side] = `${box[side]}px`;
  }

  function endFrame() {
    flashing++;
    if (!frame) return;
    frame.hidden = true;
    frame.classList.remove('flash');
  }

  // Outlines a place for two seconds, following it while the page scrolls there. `boxOf`
  // gives where it is at the moment.
  function flashFrame(boxOf, color) {
    ensure();
    endFrame();
    const mine = flashing;
    const until = performance.now() + 2000;
    const step = () => {
      if (mine !== flashing) return;
      const box = performance.now() < until ? boxOf() : null;
      if (!box) return endFrame();
      outline(box, HL.colorValue(color));
      frame.classList.add('flash');
      requestAnimationFrame(step);
    };
    step();
  }

  // The text box for a note, a Learn more question (kind 'question', purple) or
  // topics (kind 'tags', green): a header with a close button, the highlighted
  // passage (`quote`, shown with its `color`), a box that grows as you type, and
  // Save. Ctrl/Cmd+Enter saves (plain Enter too for topics) and Escape cancels.
  // For topics, `suggestions` (topics used elsewhere, most used first) show as chips
  // that add themselves to the box.
  function showNote(rect, { text = '', placeholder = 'Add a note…', title = 'Note', kind = 'note', quote = '', color = '', suggestions = [] } = {}) {
    ensure();
    clearTimeout(messageTimer);
    noteKind = kind;
    syncChips = () => {};
    bar.className = `bar note-mode ${kind === 'note' ? '' : kind}`.trim();
    bar.replaceChildren();

    const heading = document.createElement('div');
    heading.className = 'note-head';
    const tile = document.createElement('span');
    tile.className = 'note-tile';
    tile.append(svgIcon(kind === 'question' ? 'learn' : kind === 'tags' ? 'tag' : 'note'));
    const headingText = document.createElement('span');
    headingText.className = 'note-title';
    headingText.textContent = title;
    const close = button('note-cancel', 'Cancel (Esc)');
    close.className = 'note-close';
    close.append(svgIcon('close'));
    heading.append(tile, headingText, close);
    bar.append(heading);

    if (quote) {
      const passage = document.createElement('div');
      passage.className = 'note-quote';
      passage.textContent = `“${quote.replace(/\s+/g, ' ').trim()}”`;
      if (color) passage.style.setProperty('--hl', color);
      bar.append(passage);
    }

    noteArea = document.createElement('textarea');
    noteArea.value = text;
    noteArea.placeholder = placeholder;
    noteArea.setAttribute('aria-label', title);
    noteArea.rows = kind === 'tags' ? 1 : 3;
    // Grows with the text; while above the passage it grows upward, so it never
    // covers the line it's about.
    const grow = () => {
      noteArea.style.height = 'auto';
      noteArea.style.height = `${Math.min(noteArea.scrollHeight + 2, 220)}px`;
      place(rect);
    };
    onNoteInput = () => {
      grow();
      syncChips();
    };
    // content/guard.js normally stops these events at the window, before the page
    // sees them, and calls handleKey / handleInput itself. These listeners are the
    // fallback for when it isn't loaded.
    noteArea.addEventListener('input', () => onNoteInput());
    noteArea.addEventListener('keydown', (e) => {
      e.stopPropagation();
      handleKey(e);
    });
    for (const type of ['keyup', 'keypress']) noteArea.addEventListener(type, (e) => e.stopPropagation());

    // "Ctrl Enter save · Esc cancel", with the keys drawn as keys.
    const hint = document.createElement('span');
    hint.className = 'hint';
    const key = (label) => {
      const k = document.createElement('kbd');
      k.textContent = label;
      return k;
    };
    const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
    if (kind === 'tags') hint.append(key(mac ? 'Return' : 'Enter'), ' save · ', key('Esc'), ' cancel');
    else hint.append(key(mac ? '⌘' : 'Ctrl'), key(mac ? 'Return' : 'Enter'), ' save · ', key('Esc'), ' cancel');
    const save = textButton('note-save', 'Save');
    save.classList.add('primary');
    save.prepend(svgIcon('check'));
    const row = document.createElement('div');
    row.className = 'row';
    row.append(hint, save);

    bar.append(noteArea);
    if (kind === 'tags' && suggestions.length) bar.append(suggestionChips(suggestions));
    bar.append(row);
    bar.hidden = false;
    syncChips();
    grow();
    noteArea.focus({ preventScroll: true });
    noteArea.setSelectionRange(text.length, text.length);
  }

  // "Your topics: #biology #memory …": at most 8 chips showing, leaving out topics
  // already typed in the box.
  function suggestionChips(suggestions) {
    const MAX_SHOWN = 8;
    const wrap = document.createElement('div');
    wrap.className = 'suggest';
    const label = document.createElement('span');
    label.className = 'suggest-label';
    label.textContent = 'Your topics';
    wrap.append(label);
    const chips = suggestions.map((tag) => {
      const chip = button('tag-suggest', `Add topic ${tag}`);
      chip.className = 'chip';
      chip.dataset.tag = tag;
      chip.textContent = `#${tag}`;
      wrap.append(chip);
      return chip;
    });
    syncChips = () => {
      const typed = HL.parseTags(noteValue());
      let shown = 0;
      for (const chip of chips) {
        chip.hidden = typed.includes(chip.dataset.tag) || shown >= MAX_SHOWN;
        if (!chip.hidden) shown++;
      }
      wrap.hidden = shown === 0;
    };
    return wrap;
  }

  // Adds a suggested topic to the end of the topics box.
  function addTag(tag) {
    if (!noteArea || !tag) return;
    const typed = noteArea.value.replace(/[\s,]+$/, '');
    noteArea.value = typed ? `${typed}, ${tag}, ` : `${tag}, `;
    noteArea.focus({ preventScroll: true });
    noteArea.setSelectionRange(noteArea.value.length, noteArea.value.length);
    onNoteInput();
  }

  function svgIcon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  function noteValue() {
    return noteArea ? noteArea.value : '';
  }

  // The note editor's shortcuts: Escape cancels, Ctrl/Cmd+Enter saves. In the topics
  // box plain Enter saves too (Shift+Enter still starts a new line).
  function handleKey(e) {
    if (!isEditingNote() || e.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      onAction('note-cancel');
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (noteKind === 'tags' && !e.shiftKey))) {
      e.preventDefault();
      onAction('note-save', noteValue());
    }
  }

  // Typing in the text box (called by content/guard.js, which keeps the input event
  // from reaching the page and so from the box's own listener too).
  function handleInput() {
    if (isEditingNote()) onNoteInput();
  }

  function button(action, label) {
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset.action = action;
    el.title = label;
    el.setAttribute('aria-label', label);
    return el;
  }

  // The label shows as a quick tooltip (CSS, from data-tip) instead of the slow
  // native one.
  function iconButton(action, label, icon = action) {
    const el = button(action, label);
    el.className = 'icon';
    el.removeAttribute('title');
    el.dataset.tip = label;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[icon]);
    svg.append(path);
    el.append(svg);
    return el;
  }

  function textButton(action, label) {
    const el = button(action, label);
    el.className = 'text-btn';
    el.textContent = label;
    return el;
  }

  // Above the target, or below it when there is no room (the other way round with
  // `preferBelow`); kept inside the viewport.
  function place(rect, preferBelow = false) {
    const gap = 8;
    const { width, height } = bar.getBoundingClientRect();
    const over = rect.top - height - gap;
    const under = rect.bottom + gap;
    const below = preferBelow ? under + height <= window.innerHeight - 4 : over < 4;
    let top = below ? under : over;
    top = Math.max(4, Math.min(top, window.innerHeight - height - 4));
    bar.dataset.side = below ? 'below' : 'above'; // tooltips go on the side away from the text
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(4, Math.min(left, window.innerWidth - width - 4));
    bar.style.top = `${top}px`;
    bar.style.left = `${left}px`;
  }

  function hide() {
    clearTimeout(messageTimer);
    if (bar) bar.hidden = true;
    noteArea = null;
    syncChips = () => {};
    onNoteInput = () => {};
  }

  function isOpen() {
    return !!bar && !bar.hidden;
  }

  function isEditingNote() {
    return isOpen() && !!noteArea;
  }

  // Saves what was typed in the open note editor (used when clicking away).
  function commitNote() {
    if (isEditingNote()) onAction('note-save', noteValue());
  }

  // True if the event happened inside the toolbar.
  function owns(event) {
    return !!host && event.composedPath().includes(host);
  }

  HL.toolbar = { init, show, showNote, showMessage, showCorner, hideCorner, flashFrame, endFrame, hide, isOpen, isEditingNote, commitNote, handleKey, handleInput, owns };
})();
