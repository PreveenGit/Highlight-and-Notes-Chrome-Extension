// Finds the article on a page, for reader mode (reader.js). It only reads the page.
//
// Every run of plain text counts toward the elements around it. The article is the
// smallest element that still holds nearly all of that text, looking first inside what
// the page itself calls its article. Menus, ads, comments and lists of links don't count.
(() => {
  const HL = globalThis.HL;
  const MIN_ARTICLE = 500; // characters; less isn't worth a reader
  const MIN_BLOCK = 40; // shorter pieces of text are mostly buttons, labels and dates
  const MOST = 0.9; // of the text: go into an element that holds this much
  const HALF = 0.5; // of the page's text: enough to believe an <article> or <main>
  const SKIP = 'script, style, noscript, template, textarea, select, button, svg, math';
  const INLINE = new Set('a abbr b bdi bdo cite code data del dfn em font i ins kbd label mark q s samp small span strong sub sup time tt u var wbr'.split(' '));
  const NOT_ROOT = new Set('p pre blockquote li dd dt'.split(' ')); // one piece of an article, not all of it

  const JUNK = 'nav, aside, footer, form, dialog, [role="navigation"], [role="complementary"], [role="contentinfo"], [role="search"], [role="dialog"], [role="alert"], [role="toolbar"], [role="menu"], [role="banner"]';
  const JUNK_NAME = new RegExp(
    '(^|-)(shar(e|ing)|social|related|recommend(ed|ations?)?|promos?|promotion|newsletters?|subscri(be|ption)|sign-?up|advert(s|isements?)?|ads?|sponsor(ed)?|' +
      'breadcrumbs?|paginat(e|ion)|pager|cookies?|consent|pop-?up|modal|comments?|respond|disqus|outbrain|taboola|no-?print|editsection|navbox|infobox|toc|sidebar)(-|$)'
  );

  // A class or id that names something around an article. "has-sidebar" on a wrapper only
  // says what else is on the page, so names like that don't count.
  function hasJunkName(el) {
    const names = `${el.getAttribute('class') || ''} ${el.id || ''}`.trim();
    if (!names) return false;
    return names.split(/\s+/).some((name) => {
      const plain = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/_+/g, '-').toLowerCase();
      return JUNK_NAME.test(plain) && !/(^|-)(has|with|without|no|is|layout)-(?!print)/.test(plain);
    });
  }

  function isJunk(el, byName = true) {
    if (el === document.body || el === document.documentElement) return false;
    if (el.matches(JUNK)) return true;
    return byName && !el.matches('article, main') && hasJunkName(el);
  }

  // Characters, where one of Chinese, Japanese or Korean says as much as about three others.
  function weigh(text) {
    const wide = text.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g);
    return text.length + (wide ? wide.length * 2 : 0);
  }

  const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim();

  // How much article text each element holds: element -> weight.
  function weighPage(byName) {
    const junk = new Map(); // element -> it, or something around it, is junk
    const inJunk = (el) => {
      if (!el) return false;
      if (!junk.has(el)) junk.set(el, isJunk(el, byName) || inJunk(el.parentElement));
      return junk.get(el);
    };
    const blocks = new Map(); // element -> { text, link }
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.nodeType === Node.ELEMENT_NODE && node.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = clean(node.data);
      if (!text) continue;
      let block = node.parentElement;
      let link = false;
      while (block !== document.body && INLINE.has(block.localName)) {
        link = link || block.localName === 'a';
        block = block.parentElement;
      }
      const sum = blocks.get(block) || { text: 0, link: 0 };
      sum.text += weigh(text);
      if (link) sum.link += weigh(text);
      blocks.set(block, sum);
    }
    const weights = new Map();
    for (const [block, { text, link }] of blocks) {
      if (text < MIN_BLOCK || link > text / 2 || inJunk(block) || !block.checkVisibility({ visibilityProperty: true })) continue;
      for (let el = block; el; el = el.parentElement) weights.set(el, (weights.get(el) || 0) + text);
    }
    return weights;
  }

  function findRoot(byName) {
    const weights = weighPage(byName);
    const of = (el) => weights.get(el) || 0;
    const all = of(document.body);
    if (all < MIN_ARTICLE) return null;
    let root = document.body;
    for (const el of document.querySelectorAll('[itemprop~="articleBody"], article, main, [role="main"]')) {
      if (of(el) >= MIN_ARTICLE && of(el) >= all * HALF && of(el) <= of(root)) root = el;
    }
    for (;;) {
      const next = [...root.children].find((el) => of(el) >= of(root) * MOST);
      if (!next) break;
      root = next;
    }
    while (NOT_ROOT.has(root.localName) && root !== document.body) root = root.parentElement;
    return root;
  }

  // The page's own title above the article: an <h1> that the tab's title repeats, or the
  // only one there is. The longest, since the site's name can be one too.
  function findHeading(root) {
    const all = [...document.querySelectorAll('h1')].filter((h) => clean(h.textContent) && h.checkVisibility({ visibilityProperty: true }));
    if (all.some((h) => root.contains(h))) return null;
    const above = all.filter((h) => h.compareDocumentPosition(root) & Node.DOCUMENT_POSITION_FOLLOWING && !h.closest('nav, aside, footer, dialog'));
    const title = clean(`${document.title} ${meta('og:title')}`).toLowerCase();
    const size = (h) => clean(h.textContent).length;
    const named = above.filter((h) => title.includes(clean(h.textContent).toLowerCase())).sort((a, b) => size(b) - size(a));
    return named[0] || (above.length === 1 ? above[0] : null);
  }

  function meta(name) {
    const el = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`);
    return clean(el && el.content);
  }

  // { root, heading, title, author, minutes }, or null when the page has no article.
  // heading is the page's own title element, if it's outside root. title is set when the
  // page shows none at all.
  function find() {
    if (!document.body) return null;
    const root = findRoot(true) || findRoot(false); // a page about comments, say
    if (!root) return null;
    const heading = findHeading(root);
    const hasTitle = heading || [...root.querySelectorAll('h1')].some((h) => clean(h.textContent) && h.checkVisibility());
    const author = meta('author') || meta('article:author');
    return {
      root,
      heading,
      title: hasTitle ? '' : meta('og:title') || clean(document.title),
      author: /^https?:|@/.test(author) || author.length > 60 ? '' : author
    };
  }

  HL.article = { find, isJunk, weigh };
})();
