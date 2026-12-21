// The formatting of a highlight's text.
//
// Every highlight has `text`: its words on one plain line, for searching and short
// previews. If the highlighted text had formatting, `rich` holds the same words as blocks:
//   rich: [{ type, level?, number?, spans: [{ text, b?, i?, s?, code?, sup?, sub?, href? }] }]
//   type:   'p', 'h' (a heading), 'li', 'quote' or 'pre' (code, with its line breaks)
//   level:  for 'li', how deep its list is nested (left out for 0); any other block inside
//           a list item has that item's level + 1
//   number: for 'li' in a numbered list
//   b, i, s, code, sup, sub: true for bold, italic, struck out, code, superscript, subscript
// In a span's text "\n" is a line break and "\t" the gap between two table cells.
//
// This is data, never HTML from the page: it is shown by creating elements one by one, so
// nothing on a web page or in a backup file can bring its own markup along.
// content/capture.js makes it.
(() => {
  const HL = globalThis.HL;
  const TYPES = ['p', 'h', 'li', 'quote', 'pre'];
  const MARKS = ['b', 'i', 's', 'code', 'sup', 'sub'];
  const TAGS = { b: 'strong', i: 'em', s: 's', code: 'code', sup: 'sup', sub: 'sub' };
  const MAX_BLOCKS = 300;
  const MAX_LEVEL = 8;
  const MAX_HREF = 2000;

  // ---- Checking ------------------------------------------------------------------

  // The words alone, to compare two versions of a text: no spaces, invisible
  // characters or capitals (a page's CSS can change those), and plain letters for the
  // styled ones browsers show in formulas.
  function letters(text) {
    return String(text).normalize('NFKC').replace(/[\s\u00ad\u200b-\u200d\u2060\ufeff]+/g, '').toLowerCase();
  }

  // An address worth keeping as a link, or '' ("javascript:" and the like).
  function safeHref(href) {
    try {
      const url = new URL(href);
      return ['http:', 'https:', 'mailto:'].includes(url.protocol) && url.href.length <= MAX_HREF ? url.href : '';
    } catch {
      return '';
    }
  }

  // `rich` with only the fields described above, or null when it can't be used, which
  // includes saying something else than `text`: the plain text is always right.
  function clean(rich, text) {
    if (!Array.isArray(rich) || rich.length > MAX_BLOCKS) return null;
    const blocks = [];
    for (const block of rich) {
      if (!block || !TYPES.includes(block.type) || !Array.isArray(block.spans)) return null;
      const spans = [];
      for (const span of block.spans) {
        if (!span || typeof span.text !== 'string') return null;
        if (!span.text) continue;
        const kept = { text: span.text };
        for (const mark of MARKS) if (span[mark] === true) kept[mark] = true;
        const href = typeof span.href === 'string' ? safeHref(span.href) : '';
        if (href) kept.href = href;
        spans.push(kept);
      }
      if (!spans.length) continue;
      const level = Number.isInteger(block.level) ? Math.min(MAX_LEVEL, Math.max(0, block.level)) : 0;
      blocks.push({
        type: block.type,
        ...(level ? { level } : {}),
        ...(block.type === 'li' && Number.isInteger(block.number) ? { number: block.number } : {}),
        spans
      });
    }
    const words = blocks.map((b) => b.spans.map((s) => s.text).join('')).join(' ');
    return blocks.length && letters(words) === letters(text) ? blocks : null;
  }

  // A highlight's formatting, or null when it has none.
  function of(h) {
    return h && h.rich ? clean(h.rich, h.text) : null;
  }

  // ---- Showing -------------------------------------------------------------------

  // Blocks -> a DocumentFragment of <p>, <ul>, <ol>, <blockquote> and <pre>.
  //   addText(parent, text): appends text (the library marks search matches here)
  //   links: false shows a link's text only
  function render(blocks, { addText = (parent, text) => parent.append(text), links = true } = {}) {
    const out = document.createDocumentFragment();
    const lists = []; // the lists still open, outermost first: { el, level, ordered, next }
    const innermost = () => lists[lists.length - 1];
    const inside = () => (innermost() ? innermost().el.lastElementChild : out);

    for (const block of blocks) {
      const level = block.level || 0;
      const item = block.type === 'li';
      // Close the lists this block isn't in. Other blocks of a list item are one level up.
      while (lists.length && innermost().level > (item ? level : level - 1)) lists.pop();

      let node;
      if (item) {
        const ordered = block.number !== undefined;
        if (innermost() && innermost().level === level && innermost().ordered !== ordered) lists.pop();
        if (!innermost() || innermost().level < level) {
          const el = document.createElement(ordered ? 'ol' : 'ul');
          if (ordered && block.number !== 1) el.start = block.number;
          inside().append(el);
          lists.push({ el, level, ordered, next: block.number });
        }
        node = document.createElement('li');
        if (ordered) {
          if (block.number !== innermost().next) node.value = block.number;
          innermost().next = block.number + 1;
        }
        innermost().el.append(node);
      } else {
        node = document.createElement(block.type === 'quote' ? 'blockquote' : block.type === 'pre' ? 'pre' : 'p');
        inside().append(node);
      }
      if (block.type === 'h') node = node.appendChild(document.createElement('strong'));
      for (const span of block.spans) addSpan(node, span, { addText, links, pre: block.type === 'pre' });
    }
    return out;
  }

  function addSpan(parent, span, { addText, links, pre }) {
    let node = parent;
    if (span.href && links) {
      const a = document.createElement('a');
      a.href = span.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.title = span.href;
      node = node.appendChild(a);
    }
    for (const mark of MARKS) if (span[mark]) node = node.appendChild(document.createElement(TAGS[mark]));
    if (pre) {
      addText(node, span.text);
      return;
    }
    span.text.split('\n').forEach((line, i) => {
      if (i) node.append(document.createElement('br'));
      if (line) addText(node, line);
    });
  }

  // Blocks -> HTML, for the clipboard and the exported page. The browser writes it from
  // the elements, so every text in it is escaped.
  function toHtml(blocks) {
    const box = document.createElement('div');
    box.append(render(blocks));
    return box.innerHTML;
  }

  // Blocks -> plain text that keeps the lines, for the clipboard.
  function toPlain(blocks) {
    let out = '';
    blocks.forEach((block, i) => {
      const indent = '  '.repeat(block.level || 0);
      const marker = block.type !== 'li' ? '' : block.number === undefined ? '- ' : `${block.number}. `;
      const text = block.spans.map((s) => s.text).join('');
      const between = i === 0 ? '' : block.type === 'li' && blocks[i - 1].type === 'li' ? '\n' : '\n\n';
      out += between + indent + marker + text.replace(/\n/g, `\n${indent}${' '.repeat(marker.length)}`);
    });
    return out;
  }

  // What Copy puts on the clipboard for a highlight: { text, html }, html only when
  // there is formatting.
  function forClipboard(h) {
    const rich = of(h);
    return rich ? { text: toPlain(rich), html: toHtml(rich) } : { text: h.text };
  }

  // Writes text to the clipboard, with its formatting if there is any.
  HL.copy = async function copy(text, html) {
    if (!html) return navigator.clipboard.writeText(text);
    const blob = (type, data) => new Blob([data], { type });
    return navigator.clipboard.write([
      new ClipboardItem({ 'text/plain': blob('text/plain', text), 'text/html': blob('text/html', html) })
    ]);
  };

  // ---- Markdown ------------------------------------------------------------------

  // Blocks -> lines of Markdown, '' for an empty line.
  function toMarkdown(blocks) {
    const lines = [];
    blocks.forEach((block, i) => {
      const indent = '    '.repeat(block.level || 0);
      if (i && !(block.type === 'li' && blocks[i - 1].type === 'li')) lines.push('');
      if (block.type === 'pre') {
        const code = block.spans.map((s) => s.text).join('');
        const fence = '`'.repeat(Math.max(3, longestRun(code) + 1));
        lines.push(...[fence, ...code.split('\n'), fence].map((line) => indent + line));
        return;
      }
      let text = block.spans.map((span) => spanMarkdown(span)).join('');
      if (block.type === 'h') text = `**${text}**`;
      const marker = block.type === 'li' ? (block.number === undefined ? '- ' : `${block.number}. `) : block.type === 'quote' ? '> ' : '';
      const next = block.type === 'quote' ? '> ' : ' '.repeat(marker.length);
      // Two trailing spaces keep a line break.
      text.split('\n').forEach((line, n, all) => {
        const hard = n < all.length - 1 && line ? '  ' : '';
        lines.push(line || n ? indent + (n ? next : marker) + escapeStart(line) + hard : indent + marker);
      });
    });
    return lines.map((line) => (line.trim() ? line : ''));
  }

  function spanMarkdown(span) {
    // The marks go around the words, not the spaces beside them.
    const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(span.text);
    if (!words) return span.text;
    let out;
    if (span.code) {
      const ticks = '`'.repeat(longestRun(words) + 1);
      const pad = words.startsWith('`') || words.endsWith('`') ? ' ' : '';
      out = ticks + pad + words + pad + ticks;
    } else {
      // An underscore inside a word (snake_case) means nothing in Markdown.
      out = words.replace(/[\\`*[\]<]/g, '\\$&').replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_');
    }
    if (span.sup) out = `<sup>${out}</sup>`;
    if (span.sub) out = `<sub>${out}</sub>`;
    if (span.s) out = `~~${out}~~`;
    if (span.i) out = `*${out}*`;
    if (span.b) out = `**${out}**`;
    if (span.href) out = `[${out}](${span.href.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))})`;
    return before.replace(/\t/g, ' ') + out.replace(/\t/g, ' ') + after.replace(/\t/g, ' ');
  }

  // "1. ", "- ", "# " or ">" at the start of a line would turn it into something else.
  function escapeStart(line) {
    return line.replace(/^([-+]|#{1,6})(?=\s)|^>/, '\\$&').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');
  }

  // The most backticks in a row.
  function longestRun(text) {
    return Math.max(0, ...(text.match(/`+/g) || []).map((run) => run.length));
  }

  HL.rich = { clean, of, safeHref, render, toHtml, toPlain, toMarkdown, forClipboard };
})();
