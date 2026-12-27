// Screenshots: choosing a part of the page by dragging over it, and remembering where on
// the page that was.
//
// A screenshot shows whatever was there, so there may be nothing to find it by later. It's
// kept as a distance from some text in it or near it: that text is found again like a
// highlight's (anchor.js), and the screenshot's place is measured from there.
(() => {
  const HL = globalThis.HL;
  const MIN_SIZE = 8; // a smaller drag was probably a click
  const ANCHOR_LENGTH = 80;
  const GOOD_ANCHOR = 12; // shorter texts ("Menu", "12") are on many pages more than once
  const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', 'touchstart', 'touchmove', 'touchend', 'wheel'];
  const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];

  const CSS = `
    :host { all: initial; }
    .veil {
      position: fixed;
      inset: 0;
      background: rgba(15, 16, 18, 0.32);
      cursor: crosshair;
      touch-action: none;
      user-select: none;
    }
    .veil.dragging { background: none; }
    .box {
      position: fixed;
      border-radius: 2px;
      box-shadow: 0 0 0 2px #fff, 0 0 0 3px rgba(0, 0, 0, 0.5), 0 0 0 200vmax rgba(15, 16, 18, 0.42);
    }
    .box[hidden] { display: none; }
    .hint {
      position: fixed;
      top: 16px;
      left: 50%;
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: calc(100vw - 32px);
      box-sizing: border-box;
      padding: 8px 8px 8px 18px;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 999px;
      background: rgba(28, 29, 32, 0.95);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.3);
      color: #f1f3f4;
      font: 500 13px/1.3 system-ui, -apple-system, 'Segoe UI', sans-serif;
      transform: translateX(-50%);
    }
    .veil.dragging .hint { display: none; }
    button {
      all: unset;
      box-sizing: border-box;
      flex: none;
      padding: 7px 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.1);
      color: #e8eaed;
      font: 600 12.5px/1.2 system-ui, -apple-system, 'Segoe UI', sans-serif;
      cursor: pointer;
    }
    button:hover { background: rgba(255, 255, 255, 0.2); }
    kbd { margin-left: 5px; color: #9aa0a6; font: 600 10.5px/1.2 system-ui, -apple-system, 'Segoe UI', sans-serif; }
  `;

  let picking = null; // while choosing: { cancel, all }

  // ---- Choosing ------------------------------------------------------------------

  // Resolves with the part of the window that was chosen, { left, top, width, height },
  // or null when it was cancelled. Nothing of this is on the page anymore by then.
  //
  // The mouse is followed at the window, before the page hears of it: a click outside an
  // open menu would close it, and the menu may be what the screenshot is for. For the same
  // reason nothing is focused. The keys come from content/guard.js.
  function pick() {
    if (picking) return Promise.resolve(null);
    const host = document.createElement('hl-picker');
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
    const veil = node('div', 'veil');
    const box = node('div', 'box');
    box.hidden = true;
    const hint = node('div', 'hint');
    hint.setAttribute('role', 'status');
    const text = node('span', '', 'Drag over what you want to save');
    const all = node('button', '', 'Everything visible');
    all.append(node('kbd', '', 'Enter'));
    const cancel = node('button', '', 'Cancel');
    cancel.append(node('kbd', '', 'Esc'));
    hint.append(text, all, cancel);
    veil.append(box, hint);
    root.append(veil);
    document.documentElement.append(host);
    try {
      host.popover = 'manual'; // above the page's own dialogs, and in full screen
      host.showPopover();
    } catch {
      // Not in this kind of document. It's still on top of everything else.
    }
    // Keys typed while a frame has the focus never reach this page.
    if (document.activeElement instanceof HTMLIFrameElement) document.activeElement.blur();

    return new Promise((resolve) => {
      let start = null; // where the drag began
      let chosen = null;

      const finish = (result) => {
        EVENTS.forEach((type) => window.removeEventListener(type, onEvent, true));
        host.remove();
        picking = null;
        resolve(result);
      };
      const whole = () => {
        const { left, top, width, height } = veil.getBoundingClientRect(); // without the scroll bars
        return { left, top, width, height };
      };
      const drag = (e) => {
        const view = whole();
        const x = Math.max(0, Math.min(e.clientX, view.width));
        const y = Math.max(0, Math.min(e.clientY, view.height));
        chosen = { left: Math.min(x, start.x), top: Math.min(y, start.y), width: Math.abs(x - start.x), height: Math.abs(y - start.y) };
        for (const side of ['left', 'top', 'width', 'height']) box.style[side] = `${chosen[side]}px`;
      };
      const reset = () => {
        start = chosen = null;
        box.hidden = true;
        veil.classList.remove('dragging');
      };

      function onEvent(e) {
        e.stopImmediatePropagation();
        // The wheel scrolls the page to what's wanted, but not halfway through a drag.
        if (e.type !== 'wheel' || start) e.preventDefault();
        // By place: with a dialog of the page open, Chrome says nothing outside it is under the mouse.
        const button = start ? null : [all, cancel].find((b) => isOver(b, e));
        if (e.type === 'contextmenu') finish(null);
        else if (e.type === 'click' && button) finish(button === all ? whole() : null);
        else if (e.type === 'pointerdown' && e.button === 0 && !button) {
          start = { x: e.clientX, y: e.clientY };
          drag(e);
          box.hidden = false;
          veil.classList.add('dragging');
        } else if (e.type === 'pointermove' && start) drag(e);
        else if (e.type === 'pointerup' && start) {
          drag(e);
          if (chosen.width >= MIN_SIZE && chosen.height >= MIN_SIZE) endAfterClick(chosen);
          else reset();
        } else if (e.type === 'pointercancel') reset();
      }

      // Letting go also makes a mouseup and a click. They must not reach the page either.
      function endAfterClick(result) {
        veil.style.visibility = 'hidden';
        start = null;
        picking = { cancel: () => {}, all: () => {} };
        setTimeout(() => finish(result));
      }

      EVENTS.forEach((type) => window.addEventListener(type, onEvent, { capture: true, passive: false }));
      picking = { cancel: () => finish(null), all: () => finish(whole()) };
    });
  }

  function isOver(el, { clientX: x, clientY: y }) {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  }

  // Called by content/guard.js for every key while choosing; the page doesn't get them.
  function handleKey(e) {
    if (!picking || e.type !== 'keydown' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!SCROLL_KEYS.includes(e.key)) e.preventDefault(); // it could type in the page's text box
    if (e.repeat) return;
    if (e.key === 'Escape') picking.cancel();
    else if (e.key === 'Enter') picking.all();
  }

  function node(tag, className, text = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (tag === 'button') el.type = 'button';
    el.textContent = text;
    return el;
  }

  // ---- Where it is ---------------------------------------------------------------

  // What to save about a part of the window, so it can be found again:
  //   anchor: { position, quote } of some text, or null when there's none to go by
  //   area:   { x, y, width, height }, measured from that text or from the page's corner
  //   text:   what it shows in words, if the page says so
  function describe(box) {
    const index = HL.anchor.buildIndex();
    const anchor = textNear(index, box);
    const range = anchor && HL.anchor.toRange(index, anchor.position.start, anchor.position.end);
    const from = originOf(range) || originOf(null);
    return {
      anchor,
      area: { x: Math.round(box.left - from.left), y: Math.round(box.top - from.top), width: Math.round(box.width), height: Math.round(box.height) },
      text: labelIn(box)
    };
  }

  // The other way round: where that part is in the window now. `range` is the anchor's text,
  // or null for the page's corner. Null when the text is hidden at the moment.
  function boxOf(range, { x, y, width, height }) {
    const from = originOf(range);
    if (!from) return null;
    const left = from.left + x;
    const top = from.top + y;
    return { left, top, width, height, right: left + width, bottom: top + height };
  }

  function originOf(range) {
    if (!range) return { left: -window.scrollX, top: -window.scrollY };
    return Array.from(range.getClientRects()).find((r) => r.width && r.height) || null;
  }

  // Some text to measure from: in the chosen part if possible, or else the nearest above it,
  // or below. Text that stays put while the page scrolls (a fixed header) is no use, unless
  // the page itself doesn't scroll.
  function textNear(index, box) {
    const fixed = new Map();
    let short = null;
    let floating = null;
    for (const { x, y } of pointsAround(box)) {
      const found = textAt(index, x, y);
      if (!found) continue;
      if (isFixed(found.node, fixed)) floating = floating || found.anchor;
      else if (found.anchor.quote.exact.length >= GOOD_ANCHOR) return found.anchor;
      else short = short || found.anchor;
    }
    const page = document.scrollingElement || document.documentElement;
    return short || (page.scrollHeight <= window.innerHeight + 4 ? floating : null);
  }

  function* pointsAround({ left, top, width, height }) {
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 4; column++) yield { x: left + (width * (column + 0.5)) / 4, y: top + (height * (row + 0.5)) / 8 };
    }
    const across = [left + 4, left + width / 2, window.innerWidth / 2];
    for (let y = top - 8; y > 0; y -= 20) for (const x of across) yield { x, y };
    for (let y = top + height + 8; y < window.innerHeight; y += 20) for (const x of across) yield { x, y };
  }

  // The text at a point of the window: from the start of the word there, or from further back
  // when little comes after it.
  function textAt(index, x, y) {
    const caret = document.caretRangeFromPoint(x, y);
    const text = caret && caret.startContainer;
    if (!text || !index.positions.has(text) || HL.painter.inEditor(text)) return null;
    const { data } = text;
    const wordAt = (offset) => {
      while (offset > 0 && !/\s/.test(data[offset - 1])) offset--;
      return offset;
    };
    const anchorFrom = (start) => {
      const range = document.createRange();
      range.setStart(text, start);
      range.setEnd(text, Math.min(text.length, start + ANCHOR_LENGTH));
      return HL.anchor.fromRange(index, range);
    };
    const word = anchorFrom(wordAt(caret.startOffset)) || anchorFrom(wordAt(data.trimEnd().length));
    const at = word && originOf(HL.anchor.toRange(index, word.position.start, word.position.end));
    if (!at || Math.abs(at.top - y) > 60) return null; // Chrome gives the closest text, also when that's far away
    const enough = word.quote.exact.length >= GOOD_ANCHOR;
    return { node: text, anchor: enough ? word : anchorFrom(wordAt(Math.max(0, data.trimEnd().length - ANCHOR_LENGTH))) };
  }

  function isFixed(text, known) {
    const passed = [];
    let fixed = false;
    for (let el = text.parentElement; el && el !== document.body; el = el.parentElement) {
      if (known.has(el)) {
        fixed = known.get(el);
        break;
      }
      passed.push(el);
      if (['fixed', 'sticky'].includes(getComputedStyle(el).position)) {
        fixed = true;
        break;
      }
    }
    passed.forEach((el) => known.set(el, fixed));
    return fixed;
  }

  // What's in the chosen part, in words: the description of the picture, chart or table that
  // fills most of it. '' when there's none.
  function labelIn(box) {
    const right = box.left + box.width;
    const bottom = box.top + box.height;
    let best = { label: '', size: 0 };
    for (const el of document.querySelectorAll('img, figure, table, video, canvas, svg, iframe, [role="img"]')) {
      const r = el.getBoundingClientRect();
      const shared = Math.max(0, Math.min(right, r.right) - Math.max(box.left, r.left)) * Math.max(0, Math.min(bottom, r.bottom) - Math.max(box.top, r.top));
      if (shared <= best.size || shared < box.width * box.height * 0.4 || shared < r.width * r.height * 0.6) continue;
      const label = HL.images.labelOf(el);
      if (label) best = { label, size: shared };
    }
    return best.label;
  }

  HL.area = { pick, isPicking: () => !!picking, handleKey, describe, boxOf };
})();
