// Adds and removes the <mark> elements that make highlights visible.
// One highlight can span many text nodes (bold, links, several paragraphs), so it
// becomes several <mark class="hl-mark"> elements sharing the same data-hl-id.
// Text the user can edit is painted by painter.js instead, so nothing is added to what
// they are writing; a highlight can have both kinds of piece. A saved image has an outline
// instead, from images.js.
(() => {
  const HL = globalThis.HL;
  const MARK_CLASS = 'hl-mark';
  const FLASH_CLASS = 'hl-flash';
  const NOTE_CLASS = 'hl-note-badge';
  const BOOKMARK_CLASS = 'hl-bookmark';
  const BOOKMARK_START_CLASS = 'hl-bookmark-start';
  const LEARN_CLASS = 'hl-learn-badge';
  const ARRIVED_CLASS = 'hl-bookmark-arrived';
  const flashTimers = new Map(); // id -> timer that ends its flash
  const SKIP_SELECTOR = 'script, style, noscript, template, textarea, input, select, option';

  function selector(id) {
    return `mark.${MARK_CLASS}[data-hl-id="${CSS.escape(id)}"]`;
  }

  // Wraps the text inside `range` and returns the created marks, then any painted Ranges.
  function wrapRange(range, id, color) {
    // Work out every piece first: splitting nodes below moves the range's boundaries.
    const pieces = [];
    const toPaint = [];
    for (const node of textNodesIn(range)) {
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.length;
      if (start >= end) continue;
      if (!node.data.slice(start, end).trim() && !isInlineWhitespace(node)) continue;
      (HL.painter.inEditor(node) ? toPaint : pieces).push({ node, start, end });
    }

    const marks = [];
    for (const { node, start, end } of pieces) {
      let target = node;
      if (end < target.length) target.splitText(end);
      if (start > 0) target = target.splitText(start);
      const mark = document.createElement('mark');
      mark.className = MARK_CLASS;
      mark.dataset.hlId = id;
      paint(mark, color);
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
      marks.push(mark);
    }
    return toPaint.length ? [...marks, ...HL.painter.add(id, toPaint, color, marks.length > 0)] : marks;
  }

  function textNodesIn(range) {
    const root = range.commonAncestorContainer;
    if (root.nodeType === Node.TEXT_NODE) return isWrappable(root) ? [root] : [];
    const out = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!range.intersectsNode(node)) {
        if (out.length) break; // past the end of the range
        continue;
      }
      if (isWrappable(node)) out.push(node);
    }
    return out;
  }

  function isWrappable(node) {
    const parent = node.parentElement;
    return !!parent && !parent.closest(SKIP_SELECTOR) && (!parent.isContentEditable || HL.painter.inEditor(parent));
  }

  // Whitespace between inline elements ("<b>a</b> <i>b</i>") should be highlighted
  // so there is no gap. Whitespace between blocks, list items or table cells should
  // not: a <mark> there would be invalid markup or show up as a stray colored space.
  function isInlineWhitespace(node) {
    const isInline = (n) => {
      if (!n) return false;
      if (n.nodeType === Node.TEXT_NODE) return n.data.trim() !== '';
      return n.nodeType === Node.ELEMENT_NODE && getComputedStyle(n).display.startsWith('inline');
    };
    return isInline(node.previousSibling) && isInline(node.nextSibling);
  }

  // `color` is a built-in name or a custom "#rrggbb"; dark custom colors get white text.
  function paint(mark, color) {
    mark.dataset.hlColor = color;
    mark.style.setProperty('background-color', HL.colorValue(color), 'important');
    mark.style.setProperty('color', HL.textOn(color), 'important');
  }

  function getMarks(id) {
    return Array.from(document.querySelectorAll(selector(id)));
  }

  // On the page, and not partly dropped or moved by a page or editor that re-rendered.
  function exists(id) {
    if (HL.images.has(id)) return HL.images.isIntact(id);
    const marked = document.querySelector(selector(id)) !== null;
    const paint = HL.painter.get(id);
    return paint ? HL.painter.isIntact(id) && (marked || !paint.marked) : marked;
  }

  // A Range that begins where the highlight does, or null if it isn't on the page.
  function startOf(id) {
    if (HL.images.has(id)) return HL.images.startOf(id);
    const starts = HL.painter.rangesOf(id).slice(0, 1);
    const mark = document.querySelector(selector(id));
    if (mark) {
      const range = document.createRange();
      range.setStart(mark, 0);
      starts.push(range);
    }
    return starts.sort((a, b) => a.compareBoundaryPoints(Range.START_TO_START, b))[0] || null;
  }

  // The first visible line box of a highlight, to place the toolbar by.
  function rectOf(id) {
    if (HL.images.has(id)) return HL.images.cornerOf(id);
    const piece = getMarks(id)[0] || HL.painter.rangesOf(id)[0];
    if (!piece) return null;
    return Array.from(piece.getClientRects()).find((r) => r.width && r.height) || piece.getBoundingClientRect();
  }

  // The highlight at a clicked point: { id, color, rect }, or null.
  function at(target, x, y) {
    const mark = target instanceof Element ? target.closest(`mark.${MARK_CLASS}`) : null;
    if (mark) return { id: mark.dataset.hlId, color: mark.dataset.hlColor, rect: mark.getBoundingClientRect() };
    return HL.painter.at(target, x, y);
  }

  function unwrap(id) {
    HL.painter.remove(id);
    HL.images.unmark(id);
    const parents = new Set();
    for (const mark of getMarks(id)) {
      const parent = mark.parentNode;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parents.add(parent);
    }
    parents.forEach((parent) => parent.normalize());
  }

  function unwrapAll() {
    const ids = new Set(Array.from(document.querySelectorAll(`mark.${MARK_CLASS}`), (m) => m.dataset.hlId));
    ids.forEach(unwrap);
    HL.painter.clear();
    HL.images.unmarkAll();
  }

  function recolor(id, color) {
    getMarks(id).forEach((mark) => paint(mark, color));
    HL.painter.update(id, { color });
    HL.images.recolor(id, color);
  }

  // Shows a highlight as a bookmark: a soft tint instead of its color, an underline,
  // and a "Resume" chip (CSS ::before) at the start of its first mark. The inline
  // color comes off so the stylesheet's tint and hover apply.
  function setBookmark(id) {
    const marks = getMarks(id);
    marks.forEach((mark, i) => {
      mark.classList.add(BOOKMARK_CLASS);
      mark.classList.toggle(BOOKMARK_START_CLASS, i === 0);
      mark.style.removeProperty('background-color');
      mark.style.removeProperty('color'); // keeps the page's own text color
    });
    HL.painter.update(id, { bookmark: true });
  }

  // Marks a highlight "learn more" with a "?" badge (CSS ::after) after its last mark,
  // the spot the note badge uses; the "?" takes priority when both apply.
  function setLearn(id, on) {
    const marks = getMarks(id);
    marks.forEach((mark, i) => mark.classList.toggle(LEARN_CLASS, !!on && i === marks.length - 1));
    HL.painter.update(id, { learn: !!on });
  }

  // Shows a badge after the last mark when there is a note, and a hover tooltip on
  // every mark: `tooltip` (the note plus any Learn more question; see HL.tooltipOf),
  // or the note itself. The badge is a CSS ::after, so the page text (and the anchor
  // index) is unchanged.
  function setNote(id, note, tooltip = note) {
    const text = typeof note === 'string' ? note.trim() : '';
    const tip = typeof tooltip === 'string' ? tooltip.trim() : '';
    const marks = getMarks(id);
    marks.forEach((mark, i) => {
      if (tip) mark.title = tip;
      else mark.removeAttribute('title');
      mark.classList.toggle(NOTE_CLASS, !!text && i === marks.length - 1);
    });
    HL.painter.update(id, { note: !!text });
  }

  // Scrolls the highlight into view and pulses it. A bookmark glows instead, and its
  // chip says "You left off here" for a moment. Returns false if it isn't on the page.
  function flash(id) {
    if (HL.images.has(id)) return HL.images.flash(id);
    const start = startOf(id);
    if (!start) return false;
    const { startContainer: node } = start;
    (node instanceof Element ? node : node.parentElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (HL.painter.get(id)) HL.painter.pulse(id);
    const marks = getMarks(id);
    if (!marks.length) return true;
    const bookmark = marks[0].classList.contains(BOOKMARK_CLASS);
    const cls = bookmark ? ARRIVED_CLASS : FLASH_CLASS;
    for (const mark of marks) {
      mark.classList.remove(cls);
      void mark.offsetWidth; // restart the animation
      mark.classList.add(cls);
    }
    clearTimeout(flashTimers.get(id));
    flashTimers.set(
      id,
      setTimeout(() => {
        flashTimers.delete(id);
        marks.forEach((mark) => mark.classList.remove(cls));
      }, bookmark ? 4000 : 2000)
    );
    return true;
  }

  HL.marker = { wrapRange, unwrap, unwrapAll, recolor, setNote, setBookmark, setLearn, flash, getMarks, exists, startOf, rectOf, at };
})();
