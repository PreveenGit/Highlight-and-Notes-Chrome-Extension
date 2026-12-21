// Reads the formatting of the text being highlighted: paragraphs, headings, lists, quotes,
// code, bold, italic, links. The result is the `rich` field described in shared/rich.js.
//
// It goes by what the reader sees (computed styles) more than by tags, because many sites
// make bold text or paragraphs out of plain <span>s and <div>s.
(() => {
  const HL = globalThis.HL;
  const MAX_CHARS = 20000; // a longer highlight stays plain
  const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'textarea']);
  const BLOCK = /^(block|flow-root|list-item|flex|grid|table|table-row|table-caption)(?![\w-])/;
  // A badge or a formula: whatever is inside, it's one piece of the line it's in.
  const ONE_PIECE = new Set(['inline-flex', 'inline-grid', 'inline-table']);

  // `range` is what is being highlighted, starting and ending in text nodes, and `text`
  // its plain text. Returns the blocks, or null when there is no formatting to keep.
  function capture(range, text) {
    if (text.length > MAX_CHARS) return null;
    const common = range.commonAncestorContainer;
    const root = common.nodeType === Node.ELEMENT_NODE ? common : common.parentElement;
    if (!root) return null;

    const styles = new Map();
    const styleOf = (el) => {
      if (!styles.has(el)) styles.set(el, getComputedStyle(el));
      return styles.get(el);
    };

    // The element whose line `el` is in: a paragraph, a list item, a table row...
    // null when it isn't shown.
    const lineOf = (el) => {
      let line = null;
      let inside = true; // still inside root
      for (let node = el; node; node = node.parentElement) {
        const { display } = styleOf(node);
        if (display === 'none') return null;
        if (inside && node !== root && (ONE_PIECE.has(display) || node.localName === 'math')) line = null;
        else if (!line && BLOCK.test(display)) line = node;
        if (node === root) inside = false;
        if (!inside && line) break;
      }
      return line || document.body;
    };

    const blocks = [];
    const itemsSeen = new Set(); // list items that have their first block
    let open = null; // the block being filled: { key, line, cell, pre, spans, ... }

    const start = (el, line, pre) => {
      const li = listItem(el, styleOf);
      const first = !!li && !pre && !itemsSeen.has(li);
      if (first) itemsSeen.add(li);
      const heading = !!el.closest('h1, h2, h3, h4, h5, h6, [role="heading"]');
      const type = pre ? 'pre' : first ? 'li' : heading ? 'h' : el.closest('blockquote') ? 'quote' : 'p';
      const depth = li ? listDepth(li, styleOf) : 0;
      const number = type === 'li' ? numberOf(li) : undefined;
      open = {
        key: pre || line,
        line,
        cell: el.closest('td, th'),
        fresh: true, // at the start of a line, where spaces don't count
        block: { type, level: li ? depth + (first ? 0 : 1) : 0, ...(number === undefined ? {} : { number }), spans: [] }
      };
      blocks.push(open.block);
    };

    const last = () => open.block.spans[open.block.spans.length - 1];

    const add = (words, format) => {
      const span = last();
      if (span && sameFormat(span, format)) span.text += words;
      else open.block.spans.push({ text: words, ...format });
    };

    // A line break, or the gap between two table cells.
    const addGap = (gap) => {
      if (!open || !last()) return;
      last().text = last().text.replace(/ $/, '');
      if (gap === '\n' && last().text.endsWith('\n\n')) return;
      last().text += gap;
      open.fresh = true;
    };

    const probe = document.createRange();
    const drawn = (node) => {
      probe.selectNodeContents(node);
      return probe.getClientRects().length > 0;
    };

    const addText = (node, data) => {
      const el = node.parentElement;
      // Text can be in the page without being drawn, like in a closed menu.
      const line = !/\S/.test(data) || drawn(node) ? lineOf(el) : null;
      if (!line) return;
      const style = styleOf(el);
      if (style.visibility !== 'visible' || style.userSelect === 'none') return; // can't be selected either
      const pre = el.closest('pre');
      const key = pre || line;
      if (!open || open.key !== key) {
        if (!/\S/.test(data)) return; // the space between two blocks
        start(el, line, pre);
      }

      if (pre) {
        // Some code blocks have an element per line instead of line breaks.
        if (open.line !== line && last() && !last().text.endsWith('\n')) add('\n', {});
        open.line = line;
        add(data.replace(/\r\n?/g, '\n'), {});
        return;
      }

      const cell = el.closest('td, th');
      if (cell !== open.cell && /\S/.test(data)) {
        addGap('\t');
        open.cell = cell;
      }
      const format = formatOf(el, line, styleOf);
      if (open.block.type === 'h') delete format.b;
      // Where the page shows line breaks in the text itself, keep them (text editors do).
      const breaks = /pre|break/.test(style.whiteSpaceCollapse || style.whiteSpace);
      (breaks ? data.split(/\r?\n/) : [data]).forEach((part, i) => {
        if (i) addGap('\n');
        let words = part.replace(/\s+/g, ' ');
        if (open.fresh) words = words.trimStart();
        if (!words) return;
        add(words, format);
        open.fresh = words.endsWith(' ');
      });
    };

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.nodeType === Node.ELEMENT_NODE && SKIP_TAGS.has(node.localName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    walker.currentNode = range.startContainer;
    for (let node = range.startContainer; node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        const from = node === range.startContainer ? range.startOffset : 0;
        const to = node === range.endContainer ? range.endOffset : node.length;
        if (to > from) addText(node, node.data.slice(from, to));
      } else if (node.localName === 'br' && open && open.key === (node.closest('pre') || lineOf(node))) {
        if (open.block.type === 'pre') add('\n', {});
        else addGap('\n');
      }
      if (node === range.endContainer) break;
    }

    const tidied = tidy(blocks);
    return worthKeeping(tidied) ? HL.rich.clean(tidied, text) : null;
  }

  // Bold, italic, links... of the text directly in `el`. Bold and italic only count when
  // the rest of the line isn't, so a page set in a bold font isn't all bold.
  function formatOf(el, line, styleOf) {
    const own = styleOf(el);
    const base = styleOf(line);
    const bold = (style) => Number(style.fontWeight) >= 600;
    const italic = (style) => /italic|oblique/.test(style.fontStyle);
    const format = {};
    if (bold(own) && !bold(base)) format.b = true;
    if (italic(own) && !italic(base)) format.i = true;
    if (el.closest('s, del, strike')) format.s = true;
    if (el.closest('code, kbd, samp, tt')) format.code = true;
    if (el.closest('sup')) format.sup = true;
    if (el.closest('sub')) format.sub = true;
    const link = el.closest('a[href]');
    // Links within the page (footnotes, a table of contents) lead nowhere from the library.
    const here = (href) => href.split('#')[0] === location.href.split('#')[0] && href.includes('#');
    if (link && typeof link.href === 'string' && !here(link.href)) {
      const href = HL.rich.safeHref(link.href);
      if (href) format.href = href;
    }
    return format;
  }

  function sameFormat(span, format) {
    const { text: _text, ...own } = span;
    const keys = Object.keys(own);
    return keys.length === Object.keys(format).length && keys.every((k) => own[k] === format[k]);
  }

  // The list item `el` is in, if it has a bullet or number. Without one it's usually
  // page layout: a menu, comments, search results.
  function listItem(el, styleOf) {
    const li = el.closest('li');
    if (!li) return null;
    const { display, listStyleType, listStyleImage } = styleOf(li);
    return display === 'list-item' && (listStyleType !== 'none' || listStyleImage !== 'none') ? li : null;
  }

  function listDepth(li, styleOf) {
    let depth = 0;
    for (let up = li.parentElement && listItem(li.parentElement, styleOf); up; up = up.parentElement && listItem(up.parentElement, styleOf)) depth++;
    return depth;
  }

  // An item's number in an <ol>, or undefined in another list.
  function numberOf(li) {
    const list = li.parentElement;
    if (!list || list.localName !== 'ol') return undefined;
    const items = [...list.children].filter((c) => c.localName === 'li');
    let number = list.hasAttribute('start') ? list.start : list.reversed ? items.length : 1;
    for (const item of items) {
      if (item.hasAttribute('value')) number = item.value;
      if (item === li) break;
      number += list.reversed ? -1 : 1;
    }
    return number;
  }

  // Removes spaces around blocks, and structure that only says where the highlight was
  // rather than how it reads: one list item, one heading, everything in one quote.
  function tidy(blocks) {
    let out = blocks.map(({ spans, ...block }) => {
      const kept = spans.map((s) => ({ ...s }));
      if (block.type === 'pre' && kept.length) kept[0].text = kept[0].text.replace(/^\s*\n/, '');
      while (kept.length && !kept[kept.length - 1].text.trimEnd()) kept.pop();
      if (kept.length) kept[kept.length - 1].text = kept[kept.length - 1].text.trimEnd();
      return { ...block, spans: kept };
    });
    out = out.filter((block) => block.spans.length);
    if (!out.length) return out;

    // One list item, perhaps with more paragraphs in it: no bullet.
    const [head, ...rest] = out;
    if (head.type === 'li' && rest.every((b) => b.type !== 'li' && b.level > head.level)) {
      out = [{ type: 'p', level: 0, spans: head.spans }, ...rest.map((b) => ({ ...b, level: b.level - head.level - 1 }))];
    }
    if (out.every((b) => b.type === 'quote')) out = out.map((b) => ({ ...b, type: 'p' }));
    if (out.length === 1 && out[0].type === 'h') out = [{ ...out[0], type: 'p' }];
    // A few words out of a code block read as code in a line.
    if (out.length === 1 && out[0].type === 'pre' && !out[0].spans.some((s) => s.text.includes('\n'))) {
      out = [{ type: 'p', level: 0, spans: out[0].spans.map((s) => ({ text: s.text.trimStart(), code: true })) }];
    }
    const outermost = Math.min(...out.map((b) => b.level));
    return out.map((b) => ({ ...b, level: b.level - outermost }));
  }

  function worthKeeping(blocks) {
    if (blocks.length !== 1) return blocks.length > 1;
    return blocks[0].type === 'pre' || blocks[0].spans.some((s) => Object.keys(s).length > 1 || /[\n\t]/.test(s.text));
  }

  HL.capture = capture;
})();
