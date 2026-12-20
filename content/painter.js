// Highlights in text the user can edit (an email draft, a document, a ChatGPT writing
// block), painted over the text instead of marked.
//
// A <mark> put in an editor could end up in what the user is writing, and many editors
// (ProseMirror, for one) take it out again within moments. The CSS Custom Highlight API
// colors text without changing the page, so a highlight here is a set of live Ranges
// plus one ::highlight() rule. marker.js decides which text comes here; nothing else
// needs to know the difference. Text boxes (<input>, <textarea>) can't be painted.
//
// ::highlight() can only set colors and underlines, so a note, Learn more and the
// bookmark show as underlines instead of badges. There is no element to click either,
// so clicks are matched by position (see at()).
(() => {
  const HL = globalThis.HL;
  // Anything inside an editable element, also its parts that can't be edited themselves.
  // ChatGPT's writing blocks are named too, since they aren't editable all the time.
  const EDITOR =
    '[contenteditable=""], [contenteditable="true" i], [contenteditable="plaintext-only" i], .writing-block-editor';
  const PULSE_MS = 300;
  const painted = new Map(); // id -> { ranges, text, marked, color, bookmark, learn, note, pulse }
  const layers = new Map(); // id -> stacking order: later highlights on top, also once repainted
  const pulseTimers = new Map(); // id -> interval that runs its pulse
  let sheet = null;

  // True for text (or an element) in an editor. (isContentEditable also covers pages
  // made editable as a whole with document.designMode.)
  function inEditor(node) {
    const el = node instanceof Element ? node : node && node.parentElement;
    return !!el && 'highlights' in CSS && (!!el.isContentEditable || !!el.closest(EDITOR));
  }

  // Paints `pieces` ({ node, start, end } in text nodes) and returns their Ranges.
  // `marked`: the same highlight also has <mark> elements outside the editor.
  function add(id, pieces, color, marked) {
    const ranges = pieces.map(({ node, start, end }) => {
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      return range;
    });
    if (!layers.has(id)) layers.set(id, layers.size);
    painted.set(id, { ranges, text: textOf(ranges), marked, color });
    const highlight = new Highlight(...ranges);
    highlight.priority = layers.get(id);
    CSS.highlights.set(nameOf(id), highlight);
    restyle();
    return ranges;
  }

  // Changes how a highlight looks: any of color, bookmark, learn, note, pulse.
  function update(id, changes) {
    const p = painted.get(id);
    if (!p) return;
    Object.assign(p, changes);
    restyle();
  }

  function remove(id) {
    if (!painted.delete(id)) return;
    stopPulse(id);
    CSS.highlights.delete(nameOf(id));
    restyle();
  }

  function clear() {
    [...painted.keys()].forEach(remove);
    layers.clear();
  }

  function nameOf(id) {
    return `hl-${id}`;
  }

  function textOf(ranges) {
    return ranges.map(String).join('');
  }

  // The highlight's Ranges, or [] when it isn't painted or the editor replaced its text.
  function rangesOf(id) {
    const p = painted.get(id);
    return p && p.ranges.every((r) => r.startContainer.isConnected) ? p.ranges : [];
  }

  // False once editing moved the Ranges off the highlighted words (or the page dropped
  // our styles): main.js then looks the words up again and repaints them.
  function isIntact(id) {
    const ranges = rangesOf(id);
    return ranges.length > 0 && textOf(ranges) === painted.get(id).text && document.adoptedStyleSheets.includes(sheet);
  }

  // One rule per highlight, in a constructed stylesheet so a page's CSP can't block it.
  function restyle() {
    sheet = sheet || new CSSStyleSheet();
    sheet.replaceSync([...painted].map(([id, p]) => `::highlight(${CSS.escape(nameOf(id))}) { ${styleOf(p)} }`).join('\n'));
    if (!document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }

  // The same looks as highlight.css, as far as ::highlight() allows.
  function styleOf({ color, bookmark, learn, note, pulse }) {
    const ink = HL.textOn(color);
    const fill = bookmark
      ? `background-color: rgba(26, 115, 232, ${pulse ? 0.4 : 0.12});` // the page's own text color
      : pulse
        ? 'background-color: #ff9e40; color: #111;'
        : `background-color: ${HL.colorValue(color)}; color: ${ink};`;
    const line = learn
      ? `underline wavy 1.5px ${ink === '#fff' && !bookmark ? '#d7aefb' : '#8430ce'}`
      : note
        ? 'underline dotted 2px currentcolor'
        : bookmark
          ? 'underline solid 2px rgba(26, 115, 232, 0.8)'
          : '';
    return fill + (line && ` text-decoration: ${line};`);
  }

  // Pulses a highlight three times (::highlight() can't be animated).
  function pulse(id) {
    stopPulse(id);
    let left = 6;
    const step = () => {
      left--;
      update(id, { pulse: left % 2 === 1 });
      if (left <= 0) stopPulse(id);
    };
    pulseTimers.set(id, setInterval(step, PULSE_MS));
    step();
  }

  function stopPulse(id) {
    clearInterval(pulseTimers.get(id));
    pulseTimers.delete(id);
  }

  // The topmost painted highlight at a point: { id, color, rect } (rect is the line that
  // was hit), or null. `target` is what was clicked, so something covering the text wins.
  function at(target, x, y) {
    if (!painted.size || !inEditor(target)) return null;
    const topFirst = [...painted.keys()].sort((a, b) => layers.get(b) - layers.get(a));
    for (const id of topFirst) {
      for (const range of rangesOf(id)) {
        const rect = Array.from(range.getClientRects()).find((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
        if (rect) return { id, color: painted.get(id).color, rect };
      }
    }
    return null;
  }

  HL.painter = { inEditor, add, update, remove, clear, get: (id) => painted.get(id), rangesOf, isIntact, pulse, at };
})();
