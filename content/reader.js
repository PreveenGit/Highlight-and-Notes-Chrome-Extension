// Reader mode: the article alone, in a comfortable size and color, on the same page.
//
// Nothing is copied. The page's own styles are switched off, reader.css lays out the
// article, and everything around it is hidden. So highlights, notes, bookmarks and saved
// images work as they always do, and belong to the page. Closing it puts the page back.
//
// Elements are marked with data-hl-r, for reader.css:
//   path   around the article: shows only children that are marked too
//   keep   the article itself, and the page's title when that's outside it
//   hide   something in the article that isn't part of it
//   flat   a table that only lays out the page, shown as plain blocks
//   math   the accessible version of a formula, shown instead of the drawn one
// The buttons, and a title if the page has none, are in a closed shadow root.
(() => {
  const HL = globalThis.HL;
  const MARK = 'data-hl-r';
  const WIDTH = '--hl-r-w'; // how wide a small picture was before the page's styles went
  const SMALL = 200; // px: pictures up to this wide keep their size
  const JUNK_MOST = 0.3; // of the article: something bigger isn't hidden for its name
  const LAYOUT = 0.5; // of the article: a table cell with this much is there for the layout
  const HIDE_TAGS = 'button, input, select, textarea, object, embed';

  const ICONS = {
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    minus: 'M19 13H5v-2h14v2z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z'
  };
  const THEMES = { auto: 'Same as your device', light: 'Light', sepia: 'Sepia', dark: 'Dark' };

  const CSS = `
    :host { all: initial; display: block; box-sizing: border-box; max-width: var(--hl-r-width); margin: 0 auto; padding: 56px 24px 0; }
    .title { margin: 0 0 12px; color: var(--hl-r-fg); font: 700 calc(var(--hl-r-size) * 1.9)/1.2 var(--hl-r-font); text-wrap: balance; overflow-wrap: anywhere; }
    .about { margin: 0; color: var(--hl-r-muted); font: 14px/1.5 system-ui, -apple-system, 'Segoe UI', sans-serif; }
    .bar {
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 2147483646;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 5px;
      border: 1px solid var(--hl-r-line);
      border-radius: 999px;
      background: var(--hl-r-bg);
      color: var(--hl-r-fg);
      font: 600 15px/1 system-ui, -apple-system, 'Segoe UI', sans-serif;
    }
    button { all: unset; box-sizing: border-box; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; cursor: pointer; }
    button:hover { background: var(--hl-r-soft); }
    button:focus-visible { outline: 2px solid var(--hl-r-link); outline-offset: 1px; }
    button:disabled { opacity: 0.35; cursor: default; background: none; }
    svg { width: 18px; height: 18px; fill: currentColor; }
    .sep { width: 18px; height: 1px; margin: 3px 0; background: var(--hl-r-line); }
    .theme::before { content: ''; width: 18px; height: 18px; box-sizing: border-box; border: 1.5px solid currentColor; border-radius: 50%; background: var(--dot); }
    .theme[data-theme='auto'] { --dot: linear-gradient(90deg, #fff 50%, #202124 50%); }
    .theme[data-theme='light'] { --dot: #fff; }
    .theme[data-theme='sepia'] { --dot: #e9d8b4; }
    .theme[data-theme='dark'] { --dot: #202124; }
    .serif { font-family: Georgia, serif; }
    @media print { .bar { display: none; } }
  `;

  let article = null; // { root, heading } while the reader is open
  let host = null;
  let buttons = {};
  let settings = HL.DEFAULT_SETTINGS.reader;
  let saving = 0; // this page's own changes still being saved
  let styles = new Set(); // the page's style sheets that were switched off
  let watcher = null;
  let seen = new WeakSet(); // elements in the article already looked at
  let wasAt = 0;
  const darkScheme = window.matchMedia('(prefers-color-scheme: dark)');

  const isOpen = () => !!article;

  // ---- Opening and closing ------------------------------------------------------

  function open() {
    if (article) return true;
    const found = HL.article.find();
    if (!found) return false;
    article = found;
    wasAt = window.scrollY;
    const place = placeOf();
    const marks = tidy(found.root); // reads the page's styles, so before they go
    if (found.heading) marks.push(...tidy(found.heading));
    const minutes = minutesOf(found.root, marks);

    const html = document.documentElement;
    html.toggleAttribute('data-hl-reader-switch', true); // no transitions between the two looks
    for (const [el, value] of marks) apply(el, value);
    markPath();
    show(minutes);
    applySettings(settings);
    quiet();
    watch();
    goTo(place);
    settle();
    return true;
  }

  // `stay` leaves the scroll position alone: the page is becoming another one.
  function close({ stay = false } = {}) {
    if (!article) return;
    const place = stay ? null : placeOf();
    const html = document.documentElement;
    html.toggleAttribute('data-hl-reader-switch', true);
    watcher.disconnect();
    document.removeEventListener('load', onLoad, true);
    for (const sheet of styles) sheet.disabled = false;
    styles = new Set();
    seen = new WeakSet();
    for (const el of document.querySelectorAll(`[${MARK}]`)) el.removeAttribute(MARK);
    for (const el of document.querySelectorAll(`[style*="${WIDTH}"]`)) {
      el.style.removeProperty(WIDTH);
      if (!el.getAttribute('style')) el.removeAttribute('style');
    }
    html.removeAttribute('data-hl-reader');
    for (const name of ['--hl-r-size', '--hl-r-font']) html.style.removeProperty(name);
    if (!html.getAttribute('style')) html.removeAttribute('style');
    host.remove();
    article = null;
    if (place) goTo(place);
    settle();
  }

  function toggle() {
    if (!article) return open();
    close();
    return true;
  }

  function settle() {
    const done = () => document.documentElement.removeAttribute('data-hl-reader-switch');
    setTimeout(done, 100);
  }

  // Called after the page changed (main.js check). The article can grow, get new ads in
  // it, or be replaced by the page's own scripts.
  function refresh() {
    if (!article) return;
    const { root, heading } = article;
    if (!root.isConnected || (heading && !heading.isConnected)) {
      close({ stay: true });
      open();
      return;
    }
    quiet();
    for (const [el, value] of tidy(root, false)) apply(el, value);
    markPath();
  }

  // ---- What to show ---------------------------------------------------------------

  function markPath() {
    for (const el of [article.root, article.heading]) {
      if (!el) continue;
      if (el !== document.body) el.setAttribute(MARK, 'keep');
      for (let up = el.parentElement; up && up !== document.documentElement; up = up.parentElement) up.setAttribute(MARK, 'path');
    }
    if (article.root === document.body) document.body.setAttribute(MARK, 'keep');
  }

  function apply(el, value) {
    if (typeof value === 'number') el.style.setProperty(WIDTH, `${value}px`);
    else el.setAttribute(MARK, value);
  }

  // What in the article to hide, and which pictures to keep small: [element, 'hide' |
  // 'math' | 'flat' | width]. With `styled`, the page still has its own styles, which say what it
  // was hiding itself.
  function tidy(root, styled = true) {
    const out = [];
    const total = root.textContent.length;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode: (el) => {
        if (el.localName === 'mark' && el.classList.contains('hl-mark')) return NodeFilter.FILTER_SKIP;
        const known = el.getAttribute(MARK);
        if (known === 'hide' || known === 'math') return NodeFilter.FILTER_REJECT;
        if (seen.has(el)) return NodeFilter.FILTER_SKIP;
        seen.add(el);
        if (el.localName === 'math') return NodeFilter.FILTER_REJECT;
        const math = mathOf(el);
        const hide = math === 'hide' || (!math && ((styled && isHidden(el)) || isExtra(el, total)));
        if (hide || math) out.push([el, hide ? 'hide' : 'math']);
        if (hide || math) return NodeFilter.FILTER_REJECT;
        if (el.matches('td') && el.textContent.length > total * LAYOUT) {
          for (let up = el; up !== root && up.matches('td, tr, tbody, table'); up = up.parentElement) out.push([up, 'flat']);
        }
        if (!el.matches('img, svg, canvas')) return NodeFilter.FILTER_SKIP;
        const { width } = el.getBoundingClientRect();
        if (styled && width > 1 && (width <= SMALL || el.localName !== 'img')) out.push([el, Math.round(width)]);
        return el.localName === 'svg' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
    });
    while (walker.nextNode());
    return out;
  }

  // Formulas are drawn with the page's styles (KaTeX, MathJax). Both also hold a MathML
  // version for screen readers, which Chrome can show by itself.
  function mathOf(el) {
    if (el.matches('.katex-mathml, mjx-assistive-mml')) return 'math';
    if (el.matches('.katex-html')) return el.parentElement.querySelector(':scope > .katex-mathml') ? 'hide' : null;
    if (el.matches('mjx-math')) return el.parentElement.querySelector(':scope > mjx-assistive-mml') ? 'hide' : null;
    return null;
  }

  // Hidden by the page, or only there for screen readers.
  function isHidden(el) {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility !== 'visible') return true;
    if (style.position !== 'absolute' && style.position !== 'fixed') return false;
    return el instanceof HTMLElement && !!el.textContent.trim() && (el.offsetWidth <= 1 || el.offsetHeight <= 1);
  }

  // In the article, but not part of it. Never something the user highlighted.
  function isExtra(el, total) {
    if (isHeadingLink(el)) return true;
    if (el.matches(HIDE_TAGS)) return !el.querySelector('mark.hl-mark');
    if (el.localName === 'iframe') return !/youtube|youtu\.be|vimeo|player/i.test(el.src);
    if (!HL.article.isJunk(el) || el.textContent.length > total * JUNK_MOST) return false;
    return !el.querySelector('mark.hl-mark') && !el.closest('mark.hl-mark');
  }

  // The "copy link", "#" or icon that sites put next to a heading, to link to it.
  function isHeadingLink(el) {
    if (el.localName !== 'a' || !(el.getAttribute('href') || '').includes('#')) return false;
    const heading = el.closest('h1, h2, h3, h4, h5, h6');
    const text = el.textContent.trim();
    return !!heading && heading.textContent.trim() !== text && /^([#¶§🔗]?|(copy|direct|perma)?-? ?link.*|anchor|permalink.*)$/iu.test(text);
  }

  function minutesOf(root, marks) {
    const hidden = marks.filter(([, value]) => value === 'hide').reduce((sum, [el]) => sum + HL.article.weigh(el.textContent.replace(/\s+/g, ' ')), 0);
    const size = HL.article.weigh(root.textContent.replace(/\s+/g, ' ')) - hidden;
    return Math.max(1, Math.round(size / 1300)); // about 230 words a minute
  }

  // Whether a highlight can be seen: it may be on a part of the page that's hidden now.
  function shows(id) {
    const start = article && HL.marker.startOf(id);
    if (!start) return true;
    const { startContainer: node } = start;
    return (node instanceof Element ? node : node.parentElement).checkVisibility();
  }

  // ---- The page's own styles ----------------------------------------------------------

  function quiet() {
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) {
      if (sheet.disabled) continue;
      sheet.disabled = true;
      styles.add(sheet);
    }
  }

  const isStyle = (node) => node.localName === 'style' || node.localName === 'link';

  function onLoad(e) {
    if (e.target instanceof Element && isStyle(e.target)) quiet();
  }

  // Pages add styles as they go.
  function watch() {
    watcher = new MutationObserver((records) => {
      if (records.some((r) => isStyle(r.target) || [...r.addedNodes].some((node) => node instanceof Element && (isStyle(node) || node.querySelector('style, link'))))) quiet();
    });
    watcher.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('load', onLoad, true);
  }

  // ---- Keeping your place ------------------------------------------------------------

  // The first piece of the article on the screen, and how far down it is; null at the top.
  function placeOf() {
    const pieces = article.root.querySelectorAll('p, li, h2, h3, h4, pre, blockquote, figure, dd, td');
    let first = true;
    for (const el of pieces) {
      const box = el.getBoundingClientRect();
      if (!box.height) continue;
      if (box.bottom > 80) return first ? { top: true } : { el, y: Math.max(box.top, 0) };
      first = false;
    }
    return { y: null };
  }

  function goTo({ el, y, top }) {
    if (top) return window.scrollTo({ top: article ? 0 : wasAt, behavior: 'instant' });
    if (!el) return;
    el.scrollIntoView({ block: 'start', behavior: 'instant' }); // also in a page that scrolls inside itself
    window.scrollBy({ top: -Math.max(y, 80), behavior: 'instant' });
  }

  // ---- The buttons -----------------------------------------------------------------------

  function show(minutes) {
    host = document.createElement('hl-reader');
    const root = host.attachShadow({ mode: 'closed' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet]; // not blocked by a page's style-src CSP

    if (article.title) {
      const title = document.createElement('h1');
      title.className = 'title';
      title.textContent = article.title;
      root.append(title);
    }
    const about = document.createElement('p');
    about.className = 'about';
    about.textContent = [location.hostname.replace(/^www\./, ''), article.author, `${minutes} min read`].filter(Boolean).join(' · ');
    root.append(about);

    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Reader mode');
    bar.setAttribute('aria-orientation', 'vertical');
    bar.addEventListener('mousedown', (e) => e.preventDefault()); // keeps a selection
    const step = (by) => change({ size: settings.size + by });
    buttons = {
      close: button(() => close(), 'close'),
      larger: button(() => step(HL.READER.step), 'plus'),
      smaller: button(() => step(-HL.READER.step), 'minus'),
      font: button(() => change({ font: next(HL.READER.fonts, settings.font) })),
      theme: button(() => change({ theme: next(HL.READER.themes, settings.theme) }))
    };
    label(buttons.close, 'Close reader mode (Esc)');
    label(buttons.larger, 'Larger text');
    label(buttons.smaller, 'Smaller text');
    buttons.font.textContent = 'Aa';
    buttons.theme.className = 'theme';
    const sep = document.createElement('span');
    sep.className = 'sep';
    bar.append(buttons.close, sep, buttons.larger, buttons.smaller, buttons.font, buttons.theme);
    root.append(bar);
    document.documentElement.insertBefore(host, document.body);
  }

  function button(onClick, icon) {
    const el = document.createElement('button');
    el.type = 'button';
    el.addEventListener('click', onClick);
    if (icon) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', ICONS[icon]);
      svg.append(path);
      el.append(svg);
    }
    return el;
  }

  function label(el, text) {
    el.title = text;
    el.setAttribute('aria-label', text);
  }

  const next = (list, value) => list[(list.indexOf(value) + 1) % list.length];

  function change(patch) {
    const place = placeOf();
    applySettings(HL.cleanReader({ ...settings, ...patch }));
    if (!place.top) goTo(place);
    saving++;
    HL.setSettings({ reader: settings })
      .catch(() => {}) // the extension was updated: still changes this page
      .then(() => setTimeout(() => saving--, 500));
  }

  function applySettings(value) {
    settings = value;
    if (!article) return;
    const html = document.documentElement;
    const { theme, font, size } = settings;
    html.setAttribute('data-hl-reader', theme === 'auto' ? (darkScheme.matches ? 'dark' : 'light') : theme);
    html.style.setProperty('--hl-r-size', `${size}px`);
    html.style.setProperty('--hl-r-font', font === 'serif' ? "Charter, Georgia, 'Times New Roman', serif" : "system-ui, -apple-system, 'Segoe UI', sans-serif");
    buttons.smaller.disabled = size <= HL.READER.min;
    buttons.larger.disabled = size >= HL.READER.max;
    buttons.font.className = font === 'serif' ? '' : 'serif'; // shows what a click gives
    label(buttons.font, font === 'serif' ? 'Switch to a plain font' : 'Switch to a book font');
    buttons.theme.dataset.theme = theme;
    label(buttons.theme, `Colors: ${THEMES[theme]}. Click to change`);
  }

  darkScheme.addEventListener('change', () => applySettings(settings));

  // Escape closes the toolbar or its note box first, if one is open. On window, so this
  // runs before main.js closes the toolbar.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !article || HL.toolbar.isOpen()) return;
      e.stopPropagation();
      close();
    },
    true
  );

  // Settings from storage. While this page saves its own, what comes back can be older
  // than the last click, and would undo it.
  function storedSettings(value) {
    if (!saving) applySettings(value);
  }

  HL.reader = { open, close, toggle, isOpen, refresh, shows, applySettings: storedSettings };
})();
