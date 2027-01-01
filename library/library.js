// Library: every highlight on every page. The same page runs in Chrome's side
// panel and as a full tab. It reads storage directly; edits go through
// HL.mutatePage and reach open tabs through their storage.onChanged sync.
(async () => {
  const HL = globalThis.HL;
  const $ = (id) => document.getElementById(id);
  const TIMELINE_PAGE = 200;
  const VIEWS = { page: 'This page', pages: 'All pages', timeline: 'Timeline', learn: 'To learn' };
  // The text box for each field: placeholder and label.
  const EDITORS = {
    note: { placeholder: 'Add a note…', label: 'Note' },
    question: { placeholder: 'What do you want to find out?', label: 'Your question' },
    answer: { placeholder: 'What did you learn?', label: 'What I learned' },
    tags: { placeholder: 'e.g. biology, memory', label: 'Topics' }
  };

  // What "Choose what to show" lists, for each of HL.FIELDS: a name and what it covers.
  const FIELD_LABELS = {
    icon: ['Website icons'],
    site: ['Website names'],
    date: ['Dates and times'],
    note: ['Notes'],
    tags: ['Topics'],
    learn: ['Learn more', 'Questions and Got it (To learn keeps them)'],
    buttons: ['Quick buttons', 'Add note, Add topic, Learn more']
  };

  const ICONS = {
    chevron: 'M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z',
    learn: 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3 1 9l11 6 9-4.91V17h2V9L12 3z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    cards: 'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H8V4h12v12z',
    note: 'M21.99 4c0-1.1-.89-2-1.99-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14l4 4-.01-18zM18 14H6v-2h12v2zm0-3H6V9h12v2zm0-3H6V6h12v2z',
    palette:
      'M12 3a9 9 0 0 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3 4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z',
    copy: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z',
    delete: 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
    bookmark: 'M17 3H7c-1.1 0-1.99.9-1.99 2L5 21l7-3 7 3V5c0-1.1-.9-2-2-2z',
    arrow: 'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    tag: 'M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58.55 0 1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41 0-.55-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z',
    flame:
      'M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69zm-9.28 5.03c1.44-.35 2.18-1.39 2.38-2.31.33-1.43-.96-2.83-.09-5.09.33 1.87 3.27 3.04 3.27 5.08.08 2.53-2.66 4.7-5.56 2.32z',
    view: 'M15 3l2.3 2.3-2.89 2.87 1.42 1.42L18.7 6.7 21 9V3h-6zM3 9l2.3-2.3 2.87 2.89 1.42-1.42L6.7 5.3 9 3H3v6zm6 12l-2.3-2.3 2.89-2.87-1.42-1.42L5.3 17.3 3 15v6h6zm12-6l-2.3 2.3-2.87-2.89-1.42 1.42 2.89 2.87L15 21h6v-6z',
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    search:
      'M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z'
  };

  // getCurrent() returns nothing in the side panel.
  const inTab = !!(await chrome.tabs.getCurrent());
  document.body.classList.toggle('in-tab', inTab);
  $('viewPage').hidden = inTab;
  $('openTab').hidden = inTab;
  const WIDE = 900; // px: from here on a tab has the views and filters beside the page
  let filtersOpen = localStorage.getItem('filtersOpen') === '1'; // under the filter button

  const state = {
    view: inTab ? 'pages' : 'page',
    query: '',
    colors: new Set(),
    tag: '', // the topic to show ('' = all)
    site: '', // the website to show ('' = all); not used in This page
    date: { preset: '', start: '', end: '' }, // the dates to show (see HL.data.dateRange)
    type: '', // 'image' or 'text' ('' = both)
    sort: 'newest',
    collapsed: new Set(),
    timelineLimit: TIMELINE_PAGE,
    expanded: new Set(), // ids of highlights shown in full (Show more)
    editing: null, // text being edited: { key, id, field: 'note'|'question'|'answer'|'tags', draft }; survives re-renders
    learnView: 'open' // To learn tab: 'open' (to learn), 'done' (learned) or 'review' (flashcards)
  };
  // library.html#learn / #learned / #review opens the To learn tab, #timeline the
  // Timeline with its progress card (the popup links there).
  const LEARN_LINKS = { '#learn': 'open', '#learned': 'done', '#review': 'review' };
  if (LEARN_LINKS[location.hash]) {
    state.view = 'learn';
    state.learnView = LEARN_LINKS[location.hash];
  } else if (location.hash === '#timeline') {
    state.view = 'timeline';
  }
  let pages = []; // every stored page (HL.data.toPages)
  let settings = HL.cleanSettings(); // for the palette (custom colors)
  let current = null; // side panel: the active tab's page, as its content script reports it
  let session = null; // the round of flashcards being reviewed (see startSession)
  let focusNext = false; // move focus to the review's next step after rendering

  // ---- Data ----------------------------------------------------------------

  async function reload() {
    const all = await chrome.storage.local.get(null);
    pages = HL.data.toPages(all);
    settings = HL.cleanSettings(all[HL.SETTINGS_KEY]);
    dropPictures();
    if (!inTab) current = await loadCurrent();
    buildColorChips();
    render();
  }

  let reloadTimer = null;
  function scheduleReload() {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(reload, 250);
  }

  async function loadCurrent() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return null;
    const res = await send(tab.id, { type: HL.MSG.LIST });
    if (!res || !Array.isArray(res.highlights)) return { tabId: tab.id, unavailable: true };
    return { tabId: tab.id, key: HL.pageKey(res.url), url: res.url, title: res.title, highlights: res.highlights };
  }

  function send(tabId, msg) {
    return chrome.tabs.sendMessage(tabId, msg).catch(() => null);
  }

  // The current tab's page in the same shape as a stored page.
  function currentPage() {
    const stored = pages.find((p) => p.key === current.key);
    return {
      key: current.key,
      url: current.url,
      title: current.title || current.url,
      site: HL.data.siteOf(current.url),
      highlights: current.highlights,
      firstAt: stored ? stored.firstAt : 0,
      lastAt: stored ? stored.lastAt : 0
    };
  }

  function isCurrent(key) {
    return !!current && !current.unavailable && current.key === key;
  }

  function findPage(key) {
    if (state.view === 'page' && isCurrent(key)) return currentPage();
    return pages.find((p) => p.key === key);
  }

  // In the "To learn" view only highlights marked "learn more" are shown (and exported);
  // Learned and Review both work on the learned ones.
  function filters() {
    const learn = state.view === 'learn' && (state.learnView === 'open' ? 'open' : 'done');
    return {
      query: state.query,
      colors: [...state.colors],
      tag: state.tag,
      site: siteFilter(),
      ...HL.data.dateRange(state.date),
      type: state.type,
      sort: state.sort,
      learn
    };
  }

  // This page is always one website, so the website filter waits for the other views.
  function siteFilter() {
    return state.view === 'page' ? '' : state.site;
  }

  function dateFiltering() {
    const { from, before } = HL.data.dateRange(state.date);
    return from !== null || before !== null;
  }

  function filtering() {
    return !!(state.query.trim() || state.colors.size || state.tag || siteFilter() || dateFiltering() || state.type);
  }

  // Whether to show a detail (one of HL.FIELDS), or leave it out because the user chose
  // so. A hidden one still shows where the search found its `text`, so that every result
  // makes sense.
  function shows(field, text = '') {
    if (!settings.hiddenFields.includes(field)) return true;
    const lower = text.toLowerCase();
    return HL.data.searchTerms(state.query).some((term) => lower.includes(term));
  }

  // The page as currently shown, i.e. with the search and filters applied.
  function visiblePage(key) {
    const page = findPage(key);
    return page && HL.data.filterAndSort([page], filters()).pages[0];
  }

  // ---- Rendering -----------------------------------------------------------

  function render() {
    buildTopicChips();
    updateMoreFilters();
    const total = pages.reduce((n, p) => n + p.highlights.length, 0);
    $('summary').textContent = total ? `${total} highlight${plural(total)} · ${pages.length} page${plural(pages.length)}` : '';
    for (const b of document.querySelectorAll('.views button')) {
      b.setAttribute('aria-selected', String(b.dataset.view === state.view));
    }
    // Reading order in This page, due order in Review.
    $('sort').hidden = state.view === 'page' || (state.view === 'learn' && state.learnView === 'review');
    $('viewTitle').textContent = VIEWS[state.view];
    const toLearn = learnCount();
    $('learnCount').textContent = String(toLearn);
    $('learnCount').hidden = !toLearn;
    document.querySelector('.views [data-view="learn"]').setAttribute('aria-label', toLearn ? `To learn, ${toLearn}` : 'To learn');
    const view =
      state.view === 'page' ? renderCurrent()
      : state.view === 'pages' ? renderPages()
      : state.view === 'learn' ? renderLearn()
      : renderTimeline();
    const editor = editorState();
    const focused = document.activeElement && document.activeElement.dataset.focus;
    $('content').replaceChildren(...view);
    addShowMore();
    packGrids();
    restoreEditor(editor);
    // Like the editor, the review keeps its focus; a new step gets it.
    const focus = focusNext ? 'next' : focused;
    focusNext = false;
    const target = focus && $('content').querySelector(`[data-focus="${focus}"]`);
    if (target) target.focus({ preventScroll: true });
  }

  // ---- Layout --------------------------------------------------------------

  function isWide() {
    return inTab && innerWidth >= WIDE;
  }

  // A wide tab has the brand, the views and the filters in a column beside the page. The
  // side panel, and a narrow tab, have them on top, with the filters under their button.
  function arrange() {
    const wide = isWide();
    document.body.classList.toggle('wide', wide);
    $('side').hidden = !wide;
    if (wide) {
      $('side').append($('brand'), $('views'), $('filters'));
      $('bar').insertBefore($('sort'), $('menuBox'));
    } else {
      $('bar').prepend($('brand'));
      $('top').append($('views'), $('filters'), $('active'));
      $('colors').after($('sort'));
    }
    showFilters();
  }

  function showFilters() {
    $('filters').hidden = !isWide() && !filtersOpen;
    updateFilterButton();
  }

  // Cards of different heights without holes between them, in reading order: every card
  // in a .grid takes as many of its short rows as it needs (see .grid.packed).
  const GRID_ROW = 4;
  const GRID_GAP = 16;
  const rowsOf = (card) => `span ${Math.ceil((card.offsetHeight + GRID_GAP) / GRID_ROW)}`;
  const resized = new ResizeObserver((entries) => {
    for (const { target } of entries) if (target.isConnected) target.style.gridRowEnd = rowsOf(target);
  });

  function packGrids() {
    resized.disconnect();
    const grids = [...$('content').querySelectorAll('.grid')];
    const cards = grids.flatMap((grid) => [...grid.children]);
    // Measured before anything changes, so the page is laid out once and keeps its place.
    const rows = cards.map(rowsOf);
    cards.forEach((card, i) => {
      card.style.gridRowEnd = rows[i];
      resized.observe(card);
    });
    for (const grid of grids) grid.classList.add('packed');
  }

  // Re-renders happen often (storage changes, tab switches, window focus), so the
  // open note editor keeps its focus and caret across them.
  function editorState() {
    const area = $('content').querySelector('.note-editor textarea');
    if (!area) return null;
    return { focused: document.activeElement === area, start: area.selectionStart, end: area.selectionEnd, scroll: area.scrollTop };
  }

  function restoreEditor(before) {
    const area = $('content').querySelector('.note-editor textarea');
    if (!area) return;
    if (!before) {
      // Just opened.
      area.focus();
      area.setSelectionRange(area.value.length, area.value.length);
    } else if (before.focused) {
      area.focus({ preventScroll: true });
      area.setSelectionRange(before.start, before.end);
      area.scrollTop = before.scroll;
    }
  }

  // Long passages are cut off after a few lines. Those get a button for the rest.
  function addShowMore() {
    const texts = [...$('content').querySelectorAll('.item-main > .text, .learn-passage > .text')];
    // Measured all together, before adding any button, so the page is laid out once.
    const cut = texts.filter((text) => text.classList.contains('open') || text.scrollHeight > text.clientHeight + 1);
    for (const text of cut) {
      const button = el('button', 'show-more');
      button.type = 'button';
      button.dataset.action = 'show-more';
      labelShowMore(button, text.classList.contains('open'));
      text.parentElement.after(button);
    }
  }

  function labelShowMore(button, open) {
    button.textContent = open ? 'Show less' : 'Show more';
    button.setAttribute('aria-expanded', String(open));
  }

  function renderCurrent() {
    if (!current || current.unavailable) {
      return [
        empty(
          "Chrome doesn't let extensions run on chrome:// pages, the Web Store or the PDF viewer. If you just installed the extension, reload the page.",
          'highlighter',
          "Highlighting isn't available here"
        )
      ];
    }
    const page = currentPage();
    if (!page.highlights.length) return [empty('Select some text on the page and pick a color.', 'highlighter', 'No highlights on this page yet')];
    const shown = HL.data.filterAndSort([page], filters()).pages[0];
    const out = [pageHero(page, shown ? shown.highlights.length : 0)];
    const bookmark = page.highlights.find((h) => h.bookmark);
    if (bookmark) out.push(jumpCard(bookmark, page));
    if (!shown) return [...out, noMatch()];

    // The page's highlights in reading order.
    const list = el('ol', 'singles');
    list.append(...shown.highlights.map((h) => item(h, page, false)));
    return [...out, list];
  }

  // The current page at a glance: its title, its site and counts, and its highlights as a
  // strip of their colors.
  function pageHero(page, shownCount) {
    const all = page.highlights;
    const hero = el('section', 'page-hero');
    hero.dataset.key = page.key;

    const top = el('div', 'hero-top');
    const tile = el('span', 'site-tile');
    tile.append(favicon(page));
    const title = el('div', 'hero-title');
    const name = el('h2');
    writeTitle(name, page.title);
    name.title = page.url;
    const about = el('p', 'muted');
    const notes = all.filter((h) => HL.noteOf(h)).length;
    const toLearn = all.filter((h) => h.learn).length;
    about.textContent = [
      shows('site', page.site) ? page.site : '',
      `${all.length} highlight${plural(all.length)}`,
      notes ? `${notes} note${plural(notes)}` : '',
      toLearn ? `${toLearn} to learn` : ''
    ]
      .filter(Boolean)
      .map((part) => part.replaceAll(' ', '\u00a0')) // wraps between the counts, not inside them
      .join(' · ');
    title.append(name, about);

    const actions = el('div', 'hero-actions');
    const filtered = shownCount < all.length;
    const copy = iconButton('copy', filtered ? `Copy ${shownCount} shown` : 'Copy as Markdown', 'copy-page');
    const del = iconButton('delete', filtered ? `Delete ${shownCount} shown` : 'Delete all', 'delete-page');
    copy.disabled = del.disabled = !shownCount;
    actions.append(copy, del);
    top.append(...(shows('icon') ? [tile] : []), title, actions);

    hero.append(top, colorStrip(all, true));
    return hero;
  }

  // "Continue reading": the page's bookmark, like the toolbar popup's card.
  function jumpCard(bookmark, page) {
    const card = el('button', 'jump-card');
    card.type = 'button';
    card.dataset.action = 'open';
    card.dataset.key = page.key;
    card.dataset.id = bookmark.id;
    card.classList.toggle('orphan', bookmark.found === false);
    card.title = bookmark.found === false ? "The bookmarked line isn't on the page right now" : 'Scroll to your bookmark';
    card.innerHTML =
      `<span class="jump-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.bookmark}"/></svg></span>` +
      '<span class="jump-body"><span class="jump-title">Continue reading</span><span class="jump-text"></span><span class="jump-when"></span></span>' +
      `<svg class="jump-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.arrow}"/></svg>`;
    card.querySelector('.jump-text').textContent = `“${bookmark.text}”`;
    card.querySelector('.jump-when').textContent =
      bookmark.found === false ? 'Not on the page right now' : shows('date') ? `Saved ${ago(bookmark.createdAt)}` : '';
    return card;
  }

  function renderPages() {
    if (!pages.length) return [empty('Select text on any page and pick a color. Everything you mark is kept here.', 'highlighter', 'Your library starts here')];
    const shown = HL.data.filterAndSort(pages, filters()).pages;
    if (!shown.length) return [noMatch()];
    const grid = el('div', 'grid');
    grid.append(...shown.map((page) => pageCard(page)));
    return [pagesBar(shown), grid];
  }

  // Above the page cards: how many are shown, and Collapse all / Expand all.
  function pagesBar(shown) {
    const bar = el('div', 'list-bar');
    const label = el('span', 'muted');
    const count = shown.reduce((sum, p) => sum + p.highlights.length, 0);
    label.textContent = `${shown.length} page${plural(shown.length)} · ${count} highlight${plural(count)}`;
    const allCollapsed = shown.every((p) => state.collapsed.has(p.key));
    const button = el('button', 'link-btn');
    button.type = 'button';
    button.dataset.action = allCollapsed ? 'expand-all' : 'collapse-all';
    button.dataset.keys = shown.map((p) => p.key).join('\n');
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.chevron}"/></svg>`;
    button.classList.toggle('up', !allCollapsed);
    const text = el('span');
    text.textContent = allCollapsed ? 'Expand all' : 'Collapse all';
    button.append(text);
    bar.append(label, button);
    return bar;
  }

  // Your reading over time: the progress card (unless filtered), then every
  // highlight by day.
  function renderTimeline() {
    if (!pages.length) return [empty('Select text on any page and pick a color. Everything you mark is kept here.', 'highlighter', 'Your library starts here')];
    const { timeline } = HL.data.filterAndSort(pages, filters());
    if (!timeline.length) return [noMatch()];
    return [...(filtering() ? [] : [progressCard()]), ...timelineList(timeline)];
  }

  // ---- Progress ------------------------------------------------------------

  // Streak, today's goal, the last 7 days as a chart and this week against last.
  function progressCard() {
    const goal = settings.dailyGoal;
    const p = HL.data.progress(pages, { goal });
    const card = el('section', 'progress-card');
    card.setAttribute('aria-label', 'Your progress');

    const top = el('div', 'progress-top');
    const flame = el('span', 'streak-icon');
    flame.classList.toggle('cold', !p.streak.current);
    flame.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.flame}"/></svg>`;
    const text = el('div', 'progress-text');
    const title = el('h2');
    title.textContent = p.streak.current ? `${p.streak.current}-day streak` : 'Start a streak today';
    const sub = el('p');
    sub.textContent = HL.data.streakNote(p.streak);
    text.append(title, sub);
    top.append(flame, text, goalMeter(p.today));

    card.append(top, weekChart(p.days, goal), weekSummary(p.week, p.lastWeek));
    return card;
  }

  // Today against the daily goal: a ring that fills up and turns green when met.
  // With no goal, just today's count.
  function goalMeter({ total, goal, goalMet }) {
    const box = el('div', 'goal');
    const label = el('div', 'goal-text');
    const value = el('strong');
    const caption = el('span');
    if (!goal) {
      value.textContent = String(total);
      caption.textContent = 'today';
      label.append(value, caption);
      box.append(label);
      return box;
    }
    box.classList.toggle('met', goalMet);
    box.setAttribute('role', 'meter');
    box.setAttribute('aria-label', "Today's goal");
    box.setAttribute('aria-valuemin', '0');
    box.setAttribute('aria-valuemax', String(goal));
    box.setAttribute('aria-valuenow', String(Math.min(total, goal)));
    box.setAttribute('aria-valuetext', `${total} of ${goal}${goalMet ? ', goal met' : ''}`);
    const r = 15;
    const length = 2 * Math.PI * r;
    const done = Math.min(1, total / goal);
    const ring = el('span', 'goal-ring');
    ring.innerHTML =
      `<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="track" cx="18" cy="18" r="${r}"/>` +
      (done ? `<circle class="fill" cx="18" cy="18" r="${r}" stroke-dasharray="${(done * length).toFixed(2)} ${length.toFixed(2)}"/>` : '') +
      '</svg>' +
      (goalMet ? `<svg class="goal-check" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.check}"/></svg>` : '');
    value.textContent = `${total} of ${goal}`;
    caption.textContent = goalMet ? 'Goal met today' : "Today's goal";
    label.append(value, caption);
    box.append(ring, label);
    return box;
  }

  const SHORT_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const LONG_DAY = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  // The last 7 days: highlights made and passages learned, stacked, with the goal
  // as a reference line. Each day shows its numbers on hover and keyboard focus.
  function weekChart(days, goal) {
    const wrap = el('div', 'week');
    const head = el('div', 'week-head');
    const name = el('span', 'week-title');
    name.textContent = 'Last 7 days';
    const legend = el('span', 'week-legend');
    legend.setAttribute('aria-hidden', 'true'); // each day's label names both series
    const keys = [['made', 'Highlights'], ['learned', 'Learned'], ...(goal ? [['goal', `Goal ${goal}`]] : [])];
    for (const [cls, label] of keys) {
      const key = el('span', `key ${cls}`);
      const text = el('span');
      text.textContent = label;
      legend.append(key, text);
    }
    head.append(name, legend);

    const plot = el('div', 'week-plot');
    plot.setAttribute('role', 'list');
    plot.setAttribute('aria-label', 'Highlights made and passages learned, last 7 days');
    const totals = days.map((d) => d.highlights + d.learned);
    const max = Math.max(goal, ...totals, 1);
    const peak = Math.max(...totals);
    if (goal) {
      const line = el('div', 'goal-line');
      line.style.setProperty('--at', String(goal / max));
      plot.append(line);
    }
    const tip = el('div', 'week-tip');
    tip.hidden = true;
    const tipValue = el('strong');
    const tipDay = el('span');
    tip.append(tipValue, tipDay);

    days.forEach((d, i) => {
      const total = totals[i];
      const summary = `${d.highlights} highlight${plural(d.highlights)} · ${d.learned} learned`;
      const col = el('div', 'week-col');
      col.classList.toggle('today', d.today);
      col.setAttribute('role', 'listitem');
      col.tabIndex = 0;
      col.setAttribute('aria-label', `${d.today ? 'Today' : LONG_DAY.format(d.time)}: ${summary}`);
      const bar = el('div', 'week-bar');
      bar.style.height = `${(total / max) * 100}%`;
      for (const [cls, n] of [['learned', d.learned], ['made', d.highlights]]) {
        if (!n) continue;
        const seg = el('span', cls);
        seg.style.flexGrow = String(n);
        bar.append(seg);
      }
      // Labeled sparingly: today, and the busiest day.
      if (total && (d.today || (total === peak && !totals.slice(i + 1).includes(peak)))) {
        const value = el('span', 'week-value');
        value.textContent = String(total);
        bar.append(value);
      }
      const label = el('span', 'week-day');
      label.textContent = d.today ? 'Today' : SHORT_DAY.format(d.time);
      col.append(bar, label);
      const show = () => {
        tipValue.textContent = summary;
        tipDay.textContent = d.today ? 'Today' : LONG_DAY.format(d.time);
        tip.hidden = false;
        tip.style.left = `${((i + 0.5) / days.length) * 100}%`;
        tip.classList.toggle('start', i === 0);
        tip.classList.toggle('end', i === days.length - 1);
      };
      const hide = () => {
        tip.hidden = true;
      };
      col.addEventListener('pointerenter', show);
      col.addEventListener('focus', show);
      col.addEventListener('pointerleave', hide);
      col.addEventListener('blur', hide);
      plot.append(col);
    });
    plot.append(tip);
    wrap.append(head, plot);
    return wrap;
  }

  // "This week: 12 highlights on 4 pages · 2 learned", and ↑/↓ against last week.
  function weekSummary(week, lastWeek) {
    const line = el('p', 'week-summary');
    const parts = [`${week.highlights} highlight${plural(week.highlights)}`];
    if (week.highlights) parts[0] += ` on ${week.pages} page${plural(week.pages)}`;
    parts.push(`${week.learned} learned`);
    const label = el('strong');
    label.textContent = 'This week';
    line.append(label, `: ${parts.join(' · ')}`);
    const now = week.highlights + week.learned;
    const before = lastWeek.highlights + lastWeek.learned;
    if (before) {
      const diff = now - before;
      const delta = el('span', `delta ${diff > 0 ? 'up' : diff < 0 ? 'down' : 'same'}`);
      delta.textContent = diff ? `${diff > 0 ? '↑' : '↓'} ${Math.abs(diff)} vs last week` : 'Same as last week';
      line.append(delta);
    }
    return line;
  }

  // Learn more on every page: a header with progress and a To learn / Learned
  // switch, then one study card per passage with its question first.
  function renderLearn() {
    const open = learnCount();
    const done = learnedCount();
    if (!open && !done) {
      return [
        empty(
          'Click Learn more under a highlight here, or select text on a page and click the graduation-cap button in the toolbar.',
          'learn',
          'Nothing marked to learn yet'
        )
      ];
    }
    if (state.learnView === 'review') return renderReview();
    const learned = state.learnView === 'done';
    const { timeline } = HL.data.filterAndSort(pages, filters());
    const head = learnHeader(open, done, timeline.length);
    if (!timeline.length) {
      const icon = learned ? 'check' : 'learn';
      if (learned ? done : open) {
        return [head, noMatch(learned ? 'Nothing learned matches your search or filters.' : 'Nothing to learn matches your search or filters.', icon)];
      }
      const message = learned
        ? 'Nothing learned yet. Click Got it on a passage once you understand it.'
        : 'All caught up: nothing left to learn.';
      return [head, empty(message, icon)];
    }
    const list = el('ul', 'learn-list grid');
    list.append(...timeline.slice(0, state.timelineLimit).map(({ highlight, page }) => learnCard(highlight, page)));
    const out = [head, list];
    const left = timeline.length - state.timelineLimit;
    if (left > 0) {
      const more = el('button', 'more');
      more.type = 'button';
      more.dataset.action = 'more';
      more.textContent = `Show more (${left} left)`;
      out.push(more);
    }
    return out;
  }

  // "3 to learn · 5 learned", a progress bar, and the switch.
  function learnHeader(open, done, shown) {
    const total = state.learnView === 'done' ? done : open;
    return learnHead({
      icon: 'learn',
      title: open ? `${open} passage${plural(open)} to learn` : 'All caught up',
      sub:
        shown < total
          ? `Showing ${shown} that match your filters.`
          : done
            ? `${done} learned so far${open ? ` · ${open} to go` : ''}.`
            : 'Click Got it on a passage once you understand it.',
      progress: { label: 'Learned', value: done, max: open + done }
    });
  }

  // The top of the To learn tab: a title, a progress bar (unless `progress` is null)
  // and the To learn / Learned / Review switch. `action` is a button beside the title.
  function learnHead({ icon: iconName, title: heading, sub: detail, progress: bar, action }) {
    const head = el('div', 'learn-head');
    const field = el('div', 'learn-field');
    const top = el('div', 'learn-head-top');
    const icon = el('span', 'learn-head-icon');
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[iconName]}"/></svg>`;
    const text = el('div', 'learn-head-text');
    const title = el('h2');
    title.textContent = heading;
    const sub = el('p');
    sub.textContent = detail;
    text.append(title, sub);
    top.append(icon, text, ...(action ? [action] : []));
    field.append(top);
    head.append(field);

    if (bar) {
      const progress = el('div', 'learn-progress');
      progress.setAttribute('role', 'progressbar');
      progress.setAttribute('aria-label', bar.label);
      progress.setAttribute('aria-valuemin', '0');
      progress.setAttribute('aria-valuemax', String(bar.max));
      progress.setAttribute('aria-valuenow', String(bar.value));
      const fill = el('span');
      fill.style.width = `${bar.max ? Math.round((bar.value / bar.max) * 100) : 0}%`;
      progress.append(fill);
      field.append(progress);
    }

    const tabs = el('div', 'learn-switch');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Learn more');
    const due = HL.data.deck(pages).due.length;
    for (const [view, label, n] of [['open', 'To learn', learnCount()], ['done', 'Learned', learnedCount()], ['review', 'Review', due]]) {
      const b = el('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset.action = 'learn-view';
      b.dataset.view = view;
      b.setAttribute('aria-selected', String(state.learnView === view));
      if (view === 'review') {
        b.title = n ? `${n} card${plural(n)} to review today` : 'Flashcards from your learned passages';
        b.classList.toggle('due', n > 0);
      }
      const count = el('span', 'switch-count');
      count.textContent = String(n);
      b.append(label, count);
      tabs.append(b);
    }
    head.append(tabs);
    return head;
  }

  // ---- Review: flashcards --------------------------------------------------
  // One round shows up to SESSION_SIZE cards: the question, then the answer, then how
  // well it was remembered. A forgotten card comes back at the end of the round until
  // it's remembered. Each answer is saved right away, so leaving halfway loses nothing.

  // The flashcards that match the search and filters.
  function reviewDeck() {
    return HL.data.deck(HL.data.filterAndSort(pages, filters()).pages);
  }

  function filterKey() {
    return JSON.stringify([state.query.trim(), [...state.colors].sort(), state.tag, state.site, state.date]);
  }

  // Starts a round with the cards due today, or for `practice` the soonest of those
  // that aren't. Practicing leaves a card's date alone unless it was forgotten.
  function startSession(practice = false) {
    const { due, later } = reviewDeck();
    const cards = (practice ? later : due).slice(0, HL.data.SESSION_SIZE);
    session = {
      filter: filterKey(),
      practice,
      queue: cards.map(({ highlight, page }) => ({ key: page.key, id: highlight.id })), // still to answer; first = on screen
      total: cards.length,
      forgotten: [], // ids forgotten in this round
      shown: false, // the answer is on screen
      undo: null // { session, card, review }: how things were before the last answer
    };
  }

  // The highlight and page of a queued card, or null once it's deleted or no longer a card.
  function cardOf({ key, id }) {
    const page = pages.find((p) => p.key === key);
    const highlight = page && page.highlights.find((h) => h.id === id);
    return highlight && HL.data.isCard(highlight) ? { highlight, page } : null;
  }

  function reviewing() {
    return state.view === 'learn' && state.learnView === 'review' && !!session && session.queue.length > 0;
  }

  function renderReview() {
    if (!session || !session.total || session.filter !== filterKey()) startSession();
    // Cards deleted, or moved back to To learn, since the round started.
    const queue = session.queue.filter(cardOf);
    session.total -= session.queue.length - queue.length;
    if (queue[0] !== session.queue[0]) session.shown = false; // a different card now
    session.queue = queue;

    const deck = reviewDeck();
    const cards = deck.due.length + deck.later.length;
    const answered = session.total - queue.length;
    let undo = null;
    if (session.undo) {
      undo = textButton('Undo', 'review-undo');
      undo.title = 'Take back your last answer';
    }
    const head = learnHead({
      icon: 'cards',
      title: session.practice ? 'Practice' : 'Review',
      sub: queue.length
        ? `Card ${answered + 1} of ${session.total}`
        : `${cards} card${plural(cards)}${filtering() ? ' that match your filters' : ''}${deck.next ? ` · next ${HL.data.comesBack(deck.next.days)}` : ''}`,
      progress: session.total ? { label: 'Cards reviewed', value: answered, max: session.total } : null,
      action: undo
    });
    if (!queue.length) return [head, reviewDone(deck, cards)];
    const { highlight, page } = cardOf(queue[0]);
    return [head, reviewCard(highlight, page)];
  }

  // The card on screen: its question and where it's from; then the answer and the
  // buttons to say how well it was remembered.
  function reviewCard(h, page) {
    const card = el('section', 'review-card');
    paint(card, h);
    card.dataset.key = page.key;
    card.dataset.id = h.id;

    const question = el('h3', 'review-question');
    question.textContent = HL.questionOf(h);

    const source = el('span', 'learn-src');
    const where = el('span');
    where.textContent = page.title;
    where.title = page.url;
    source.append(...(shows('icon') ? [favicon(page)] : []), where);

    if (!session.shown) {
      const show = el('button', 'review-show');
      show.type = 'button';
      show.dataset.action = 'review-show';
      show.dataset.focus = 'next';
      show.title = 'Show the answer (Space)';
      show.textContent = 'Show answer';
      card.append(question, source, show);
      return card;
    }

    card.classList.add('shown');
    card.append(question);
    const back = el('div', 'review-answer');
    const answer = HL.answerOf(h);
    if (answer) {
      const box = el('div', 'learned-answer');
      const label = el('span', 'answer-label');
      label.textContent = 'What I learned';
      const body = el('span');
      body.textContent = answer;
      box.append(label, body);
      back.append(box);
    }
    const passage = el('div', 'learn-passage');
    passage.dataset.action = 'open';
    passage.tabIndex = 0;
    passage.setAttribute('role', 'button');
    passage.title = isCurrent(page.key) ? 'Show on page' : 'Open the page and show';
    addPassage(passage, h);
    back.append(passage);
    const note = HL.noteOf(h);
    if (note && shows('note')) {
      const noteEl = el('div', 'user-note');
      noteEl.textContent = note;
      back.append(noteEl);
    }
    card.append(back, source, gradeButtons(h));
    return card;
  }

  // Forgot / Hard / Knew it, each with when the card comes back. In practice, and for a
  // card already forgotten in this round, remembering it doesn't move its date, so
  // there's no Hard.
  function gradeButtons(h) {
    const retry = session.practice || session.forgotten.includes(h.id);
    const comesBack = (result) => HL.data.intervalLabel(HL.data.gradeReview(h, result).interval);
    const choices = [
      ['forgot', 'Forgot', 'again now', 1],
      ...(retry ? [] : [['hard', 'Hard', comesBack('hard'), 2]]),
      ['good', 'Knew it', retry ? HL.data.intervalLabel(HL.data.daysUntilDue(h)) : comesBack('good'), 3]
    ];
    const box = el('div', 'grades');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'How well did you remember it?');
    box.tabIndex = -1;
    box.dataset.focus = 'next';
    const prompt = el('p');
    prompt.textContent = 'How well did you remember it?';
    const row = el('div', 'grade-row');
    for (const [result, label, when, key] of choices) {
      const b = el('button', `grade ${result}`);
      b.type = 'button';
      b.dataset.action = 'review-grade';
      b.dataset.result = result;
      b.dataset.focus = `grade-${result}`;
      b.title = `Press ${key}`;
      const name = el('strong');
      name.textContent = label;
      const sub = el('span');
      sub.textContent = when;
      b.append(name, sub);
      row.append(b);
    }
    box.append(prompt, row);
    return box;
  }

  // No card on screen: the round is finished, nothing is due, or there are no cards.
  function reviewDone(deck, cards) {
    const box = el('section', 'review-done');
    box.tabIndex = -1;
    box.dataset.focus = 'next';
    const icon = el('span', 'empty-icon');
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[cards ? 'check' : 'cards']}"/></svg>`;
    const title = el('h3');
    const text = el('p');
    const buttons = el('div', 'review-actions');
    const next = deck.next
      ? `${deck.next.count} card${plural(deck.next.count)} come${deck.next.count === 1 ? 's' : ''} back ${HL.data.comesBack(deck.next.days)}.`
      : '';

    if (session.total) {
      const missed = session.forgotten.length;
      const more = deck.due.length;
      title.textContent = `${session.total} card${plural(session.total)} ${session.practice ? 'practiced' : 'reviewed'}`;
      text.textContent = [
        missed ? `You remembered ${session.total - missed} of ${session.total} the first time.` : session.total === 1 ? 'You remembered it.' : 'You remembered every one.',
        more ? `${more} more to review today.` : next
      ]
        .filter(Boolean)
        .join(' ');
      if (more) {
        const keepGoing = textButton('Keep going', 'review-start');
        keepGoing.classList.add('primary');
        buttons.append(keepGoing);
      } else if (deck.later.length) buttons.append(textButton('Practice more', 'review-practice'));
    } else if (cards) {
      title.textContent = 'Nothing to review today';
      text.textContent = next;
      buttons.append(textButton('Practice now', 'review-practice'));
    } else if (filtering()) {
      title.textContent = 'No flashcards match your filters';
      text.textContent = 'Clear the search and filters to see the others.';
      buttons.append(textButton('Clear search and filters', 'clear-filters'));
    } else {
      title.textContent = 'No flashcards yet';
      text.textContent =
        'Write a question on a passage to learn, then click Got it once you understand it. It comes back here as a flashcard: tomorrow, then after longer and longer breaks as you remember it.';
    }
    box.append(icon, title, text);
    const n = deck.noQuestion;
    if (n) {
      const hint = el('p', 'review-hint');
      hint.textContent = `${n} learned passage${plural(n)} ${n === 1 ? 'has' : 'have'} no question. Add one to review ${n === 1 ? 'it' : 'them'} too.`;
      buttons.append(textButton('Show learned passages', 'review-learned'));
      box.append(hint);
    }
    box.append(buttons);
    return box;
  }

  function showAnswer() {
    if (!reviewing() || session.shown) return;
    session.shown = true;
    focusNext = true;
    render();
  }

  // Saves how well the card on screen was remembered and moves to the next one.
  async function gradeCard(result) {
    if (!reviewing() || !session.shown) return;
    const [card, ...rest] = session.queue;
    const { highlight } = cardOf(card);
    const forgot = result === 'forgot';
    const known = session.forgotten.includes(card.id);
    // A new date for the first answer; in practice, only when it was forgotten.
    const review = !known && (forgot || !session.practice) ? HL.data.gradeReview(highlight, result) : null;
    session = {
      ...session,
      queue: forgot ? [...rest, card] : rest,
      forgotten: forgot && !known ? [...session.forgotten, card.id] : session.forgotten,
      shown: false,
      undo: { session, card, review: highlight.review }
    };
    focusNext = true;
    render();
    if (review) await updateHighlight(card.key, card.id, (h) => ({ ...h, review }));
  }

  // Back to the card just answered, with the schedule it had.
  async function undoGrade() {
    if (!session || !session.undo) return;
    const { session: before, card, review } = session.undo;
    session = before;
    focusNext = true;
    render();
    await updateHighlight(card.key, card.id, (h) => {
      const { review: _new, ...rest } = h;
      return review ? { ...rest, review } : rest;
    });
  }

  // A passage on the Learn more track: the question first, the passage in its
  // highlight color, the note, then (learned) what was learned; where it's from,
  // and Got it or Learn again.
  function learnCard(h, page) {
    const learned = HL.learnStateOf(h) === 'learned';
    const card = el('li', 'learn-card');
    card.classList.toggle('learned', learned);
    paint(card, h);
    card.dataset.key = page.key;
    card.dataset.id = h.id;
    const terms = HL.data.searchTerms(state.query);
    const editing = (field) => !!state.editing && state.editing.id === h.id && state.editing.key === page.key && state.editing.field === field;

    const question = HL.questionOf(h);
    const row = el('div', 'learn-q');
    const mark = el('span', 'q-mark');
    mark.textContent = learned ? '✓' : '?';
    mark.setAttribute('aria-hidden', 'true');
    row.append(mark);
    if (editing('question')) {
      const label = el('span', 'q-label');
      label.textContent = 'Your question';
      row.append(label);
    } else {
      const text = el('button', question ? 'q-text' : 'q-text blank');
      text.type = 'button';
      text.dataset.action = 'question';
      text.title = question ? 'Edit question' : 'Add a question';
      if (question) appendWithHits(text, question, terms);
      else text.textContent = learned ? 'Add a question to review this as a flashcard' : 'What do you want to find out? Add a question';
      row.append(text);
    }
    card.append(row);
    if (editing('question')) card.append(noteEditor());

    const passage = el('div', 'learn-passage');
    passage.dataset.action = 'open';
    passage.tabIndex = 0;
    passage.setAttribute('role', 'button');
    passage.title = isCurrent(page.key) ? 'Show on page' : 'Open the page and show';
    addPassage(passage, h, terms);
    card.append(passage);

    // The note, if any, stays a note.
    const note = HL.noteOf(h);
    if (editing('note')) card.append(noteEditor());
    else if (note && shows('note', note)) {
      const noteEl = el('button', 'user-note');
      noteEl.type = 'button';
      noteEl.dataset.action = 'note';
      noteEl.title = 'Edit note';
      appendWithHits(noteEl, note, terms);
      card.append(noteEl);
    }

    // Learned: what was learned.
    if (learned) {
      const answer = HL.answerOf(h);
      if (editing('answer')) card.append(noteEditor());
      else if (answer) {
        const box = el('button', 'learned-answer');
        box.type = 'button';
        box.dataset.action = 'answer';
        box.title = 'Edit what you learned';
        const label = el('span', 'answer-label');
        label.textContent = 'What I learned';
        const body = el('span');
        appendWithHits(body, answer, terms);
        box.append(label, body);
        card.append(box);
      }
    }

    if (editing('tags')) card.append(noteEditor());
    else {
      const topics = topicChips(h, terms);
      if (topics) card.append(topics);
    }

    const foot = el('div', 'learn-foot');
    const source = el('span', 'learn-src');
    const where = el('span');
    const review = HL.data.isCard(h) ? `review ${HL.data.comesBack(HL.data.daysUntilDue(h))}` : '';
    const when = learned ? `learned ${ago(h.learnedAt)}` : ago(h.createdAt);
    where.textContent = [page.title, ...(shows('date') ? [when, review] : [])].filter(Boolean).join(' · ');
    where.title = page.url;
    source.append(...(shows('icon') ? [favicon(page)] : []), where);
    const tools = el('div', 'learn-tools');
    const extra = el('div', 'item-actions');
    extra.append(
      ...(h.image ? [iconButton('view', 'View larger', 'view')] : []),
      iconButton('copy', h.image ? `Copy ${HL.imageName(h).toLowerCase()}` : 'Copy text', 'copy'),
      ...(learned ? [iconButton('close', 'Remove from Learned', 'unlearn')] : []),
      iconButton('delete', h.image ? `Delete ${HL.imageName(h).toLowerCase()}` : 'Delete highlight', 'delete')
    );
    tools.append(extra);
    if (learned) {
      if (!HL.answerOf(h) && !editing('answer')) tools.append(pillButton('note', 'Add what you learned', 'answer'));
      tools.append(pillButton('learn', 'Learn again', 'learn-again', 'Move back to To learn'));
    } else {
      const got = pillButton('check', 'Got it', 'learn', 'Got it: move to Learned');
      got.classList.add('got');
      tools.append(got);
    }
    foot.append(source, tools);
    card.append(foot);
    return card;
  }

  function learnCount() {
    return pages.reduce((n, p) => n + p.highlights.filter((h) => HL.learnStateOf(h) === 'learn').length, 0);
  }

  function learnedCount() {
    return pages.reduce((n, p) => n + p.highlights.filter((h) => HL.learnStateOf(h) === 'learned').length, 0);
  }

  // The timeline: highlights grouped by day ("Today", "Yesterday", ...).
  function timelineList(timeline) {
    const out = [];
    let list = null;
    let day = null;
    for (const { highlight, page } of timeline.slice(0, state.timelineLimit)) {
      const label = dayLabel(highlight.createdAt);
      if (label !== day) {
        day = label;
        const section = el('section', 'day');
        const heading = el('h2', 'day-label');
        const name = el('span');
        name.textContent = label;
        const count = el('span', 'day-count');
        heading.append(name, count);
        list = el('ol', 'singles grid');
        section.append(heading, list);
        out.push(section);
      }
      list.append(item(highlight, page, true));
      const count = list.parentNode.querySelector('.day-count');
      count.textContent = String(list.children.length);
    }
    const left = timeline.length - state.timelineLimit;
    if (left > 0) {
      const more = el('button', 'more');
      more.type = 'button';
      more.dataset.action = 'more';
      more.textContent = `Show more (${left} left)`;
      out.push(more);
    }
    return out;
  }

  // A page with its highlights: the site icon in a tile, the title and site, a count, the
  // page actions and a collapse toggle. Clicking the header's empty space collapses it
  // too; a collapsed card shows its first highlight and a strip of all their colors.
  function pageCard(page) {
    const collapsed = state.collapsed.has(page.key);
    const n = page.highlights.length;
    const card = el('section', 'card');
    card.dataset.key = page.key;
    card.classList.toggle('current', isCurrent(page.key));
    card.classList.toggle('collapsed', collapsed);

    const head = el('div', 'card-head');
    head.dataset.action = 'toggle';
    head.title = collapsed ? 'Expand' : 'Collapse';

    const tile = el('span', 'site-tile');
    tile.append(favicon(page));

    const title = el('div', 'card-title');
    const link = el('a');
    link.href = page.url;
    link.title = isCurrent(page.key) ? page.url : `Open ${page.url}`;
    link.dataset.action = 'open-page';
    writeTitle(link, page.title, HL.data.searchTerms(state.query));
    const meta = el('span', 'meta muted');
    if (isCurrent(page.key)) {
      const badge = el('span', 'badge');
      badge.textContent = 'Current tab';
      meta.append(badge);
    }
    meta.append([shows('site', page.site) ? page.site : '', shows('date') ? ago(page.lastAt) : ''].filter(Boolean).join(' · '));
    title.append(link, ...(meta.textContent ? [meta] : []));

    const count = el('span', 'count-pill');
    count.textContent = String(n);
    count.title = `${n} highlight${plural(n)}`;

    const actions = el('div', 'card-actions');
    actions.append(
      iconButton('copy', 'Copy as Markdown', 'copy-page'),
      iconButton('delete', `Delete ${n} highlight${plural(n)}`, 'delete-page')
    );

    const toggle = iconButton('chevron', collapsed ? 'Expand' : 'Collapse', 'toggle');
    toggle.classList.add('toggle');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    head.append(...(shows('icon') ? [tile] : []), title, count, actions, toggle);
    card.append(head);

    if (collapsed) {
      const preview = el('p', 'card-preview');
      preview.dataset.action = 'toggle';
      const first = el('span', 'preview-text');
      const ink = el('span', 'ink');
      paint(first, page.highlights[0]);
      ink.textContent = page.highlights[0].image ? HL.labelOf(page.highlights[0]) : page.highlights[0].text; // the marker does for the quotes
      first.append(ink);
      preview.append(first);
      if (n > 1) {
        const more = el('span', 'more-count');
        more.textContent = `+${n - 1} more`;
        preview.append(more);
      }
      card.append(preview, colorStrip(page.highlights));
    } else {
      card.append(itemList(page.highlights, page, false));
    }
    return card;
  }

  // A page's highlights as a strip: a piece for each, in its color, longer for longer
  // passages. With `jump`, clicking a piece goes to its highlight.
  const STRIP_MOST = 80;
  function colorStrip(highlights, jump = false) {
    const strip = el('div', 'strip');
    strip.setAttribute('aria-hidden', 'true'); // the list below says the same
    for (const h of highlights.filter((h) => !h.bookmark).slice(0, STRIP_MOST)) {
      const piece = el(jump ? 'button' : 'span');
      piece.style.background = HL.colorValue(h.color);
      piece.style.flexGrow = String(Math.round(Math.sqrt(HL.labelOf(h).length + 20)));
      if (jump) {
        piece.type = 'button';
        piece.tabIndex = -1;
        piece.dataset.action = 'open';
        piece.dataset.id = h.id;
        piece.title = HL.labelOf(h).slice(0, 120);
        piece.classList.toggle('orphan', h.found === false);
      }
      strip.append(piece);
    }
    return strip;
  }

  function itemList(highlights, page, showPage) {
    const list = el('ul', 'items');
    list.append(...highlights.map((h) => item(h, page, showPage)));
    return list;
  }

  function item(h, page, showPage) {
    const orphan = h.found === false; // only known in the "This page" view
    const li = el('li', 'item');
    li.dataset.key = page.key;
    li.dataset.id = h.id;
    li.classList.toggle('orphan', orphan);
    li.classList.toggle('bookmark', !!h.bookmark);
    paint(li, h);

    const terms = HL.data.searchTerms(state.query);
    const note = HL.noteOf(h);
    const learnState = HL.learnStateOf(h);
    const question = learnState === 'none' ? '' : HL.questionOf(h);
    const editingField = !!state.editing && state.editing.id === h.id && state.editing.key === page.key ? state.editing.field : null;
    const editing = !!editingField;

    const main = el('div', 'item-main');
    main.dataset.action = 'open';
    main.tabIndex = 0;
    main.setAttribute('role', 'button');
    main.title = orphan ? '' : isCurrent(page.key) ? 'Show on page' : 'Open the page and show';
    addPassage(main, h, terms);

    // The note and the Learn more question are their own buttons: clicking one edits it.
    let noteEl = null;
    if (note && editingField !== 'note' && shows('note', note)) {
      noteEl = el('button', 'user-note');
      noteEl.type = 'button';
      noteEl.dataset.action = 'note';
      noteEl.title = 'Edit note';
      appendWithHits(noteEl, note, terms);
    }
    let questionEl = null;
    if (question && editingField !== 'question' && shows('learn', question)) {
      questionEl = el('button', 'item-question');
      questionEl.type = 'button';
      questionEl.dataset.action = 'question';
      questionEl.title = 'Edit question';
      const mark = el('span', 'q-mark small');
      mark.textContent = '?';
      mark.setAttribute('aria-hidden', 'true');
      const body = el('span');
      appendWithHits(body, question, terms);
      questionEl.append(mark, body);
    }

    const meta = el('span', 'meta');
    if (h.bookmark) {
      const tag = el('span', 'bookmark-tag');
      tag.textContent = 'Bookmark';
      meta.append(tag);
    }
    if (learnState !== 'none' && shows('learn', question)) {
      const tag = el('span', learnState === 'learn' ? 'learn-tag' : 'learned-tag');
      tag.textContent = learnState === 'learn' ? 'To learn' : 'Learned';
      meta.append(tag);
    }
    // On the timeline (showPage) the page is named first. The day is the heading there, so
    // the time of day is enough.
    let source = null;
    if (showPage) {
      source = el('div', 'item-source');
      const name = el('span');
      name.textContent = page.title;
      name.title = page.url;
      source.append(...(shows('icon') ? [favicon(page)] : []), name);
    }
    const when = showPage ? timeOfDay(h.createdAt) : ago(h.createdAt);
    meta.append(
      [
        orphan ? 'Not found on the page right now' : shows('date') ? when : '',
        showPage && shows('site', page.site) ? page.site : ''
      ]
        .filter(Boolean)
        .join(' · ')
    );
    // The note, the editor and the quick actions sit outside .item-main, which is
    // itself a button.
    const body = el('div', 'item-body');
    if (source) body.append(source);
    body.append(main);
    if (noteEl) body.append(noteEl);
    if (questionEl) body.append(questionEl);
    const topics = editingField === 'tags' ? null : topicChips(h, terms);
    if (topics) body.append(topics);
    // The meta line and the tools share a row. The tools are the color/copy/delete icons,
    // which show on hover, and to their right the quick actions, always visible and always
    // in the same place, so notes and Learn more are easy to find.
    const foot = el('div', 'item-foot');
    const tools = el('div', 'tools');
    const actions = el('div', 'item-actions');
    tools.append(actions);
    if (!editing && shows('buttons')) {
      if (!note && shows('note')) tools.append(pillButton('note', 'Add note', 'note'));
      if (!HL.tagsOf(h).length && shows('tags')) tools.append(pillButton('tag', 'Add topic', 'tags', 'Add topics, like biology or memory'));
      // Learned passages are managed in the To learn tab (Learned), so no button here.
      if (learnState !== 'learned' && shows('learn')) {
        tools.append(
          learnState === 'learn'
            ? pillButton('check', 'Got it', 'learn', 'Got it: move to Learned')
            : pillButton('learn', 'Learn more', 'learn', 'Mark to learn more and write what you want to find out')
        );
        tools.lastChild.classList.add('learn', ...(learnState === 'learn' ? ['on'] : []));
      }
    }
    actions.append(
      ...(h.image ? [iconButton('view', 'View larger', 'view')] : []),
      ...(h.bookmark ? [] : [iconButton('palette', 'Change color', 'pick')]), // bookmarks have no color
      iconButton('copy', h.image ? `Copy ${HL.imageName(h).toLowerCase()}` : 'Copy text', 'copy'),
      iconButton('delete', h.bookmark ? 'Delete bookmark' : h.image ? `Delete ${HL.imageName(h).toLowerCase()}` : 'Delete highlight', 'delete')
    );
    // With the details and buttons hidden, the icons get no line of their own.
    li.classList.toggle('bare', !meta.textContent && !meta.children.length && tools.children.length === 1);
    foot.append(meta, tools);
    body.append(foot);
    if (editing) body.append(noteEditor());

    const swatches = el('div', 'swatches');
    const choices = HL.palette(settings);
    if (!h.bookmark && HL.isColor(h.color) && !choices.includes(h.color)) choices.push(h.color); // a removed custom color
    for (const name of choices) {
      const b = el('button');
      b.type = 'button';
      b.dataset.action = 'color';
      b.dataset.color = name;
      b.title = HL.colorLabel(name);
      b.setAttribute('aria-label', `Change to ${HL.colorLabel(name)}`);
      b.setAttribute('aria-current', String(name === h.color));
      b.style.background = HL.colorValue(name);
      swatches.append(b);
    }
    swatches.append(addColorButton('Add your own color', 'add-color-item'));
    actions.append(swatches); // opens under the color button

    li.append(body);
    return li;
  }

  // The text box for the note, the Learn more question, what was learned or the
  // topics (state.editing.field), with a small label. Topics get one line (Enter
  // saves) and chips of the topics already in use, to add with a click.
  function noteEditor() {
    const field = state.editing.field || 'note';
    const kind = EDITORS[field] || EDITORS.note;
    const box = el('div', `note-editor ${field}`);
    box.dataset.action = 'noop'; // clicks inside must not open the highlight
    const label = el('span', 'editor-label');
    label.textContent = kind.label;
    box.append(label);
    const area = el('textarea');
    area.value = state.editing.draft;
    area.rows = field === 'tags' ? 1 : 3;
    area.placeholder = kind.placeholder;
    area.setAttribute('aria-label', kind.label);
    let syncChips = () => {};
    let suggest = null;
    if (field === 'tags') {
      const chips = HL.data.topics(pages).map(({ tag }) => {
        const chip = el('button', 'topic');
        chip.type = 'button';
        chip.dataset.action = 'tag-suggest';
        chip.dataset.tag = tag;
        chip.title = `Add #${tag}`;
        chip.textContent = `#${tag}`;
        return chip;
      });
      if (chips.length) {
        suggest = el('div', 'topic-suggest');
        const caption = el('span', 'muted');
        caption.textContent = 'Your topics';
        suggest.append(caption, ...chips);
        syncChips = () => {
          const typed = HL.parseTags(area.value);
          let shown = 0;
          for (const chip of chips) {
            chip.hidden = typed.includes(chip.dataset.tag) || shown >= 8;
            if (!chip.hidden) shown++;
          }
          suggest.hidden = !shown;
        };
        syncChips();
      }
    }
    area.addEventListener('input', () => {
      if (state.editing) state.editing.draft = area.value;
      syncChips();
    });
    const row = el('div', 'note-row');
    const hint = el('span', 'hint muted');
    const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
    hint.textContent = field === 'tags' ? 'Separate with commas · ↵ to save' : mac ? '⌘↵ to save' : 'Ctrl+Enter to save';
    const cancel = textButton('Cancel', 'note-cancel');
    const save = textButton('Save', 'note-save');
    save.classList.add('primary');
    row.append(hint, cancel, save);
    box.append(area, ...(suggest ? [suggest] : []), row);
    return box;
  }

  // A highlight's topics as chips: clicking one shows only that topic (again: all
  // topics); the last chip edits them. Nothing when it has none.
  function topicChips(h, terms) {
    const tags = HL.tagsOf(h);
    if (!tags.length || !shows('tags', tags.map((tag) => `#${tag}`).join(' '))) return null;
    const row = el('div', 'topics');
    for (const tag of tags) {
      const on = state.tag === tag;
      const chip = el('button', 'topic');
      chip.type = 'button';
      chip.dataset.action = 'tag-filter';
      chip.dataset.tag = tag;
      chip.classList.toggle('on', on);
      chip.setAttribute('aria-pressed', String(on));
      chip.title = on ? 'Show all topics' : `Show only #${tag}`;
      appendWithHits(chip, `#${tag}`, terms);
      row.append(chip);
    }
    const edit = el('button', 'topic edit');
    edit.type = 'button';
    edit.dataset.action = 'tags';
    edit.title = 'Edit topics';
    edit.setAttribute('aria-label', 'Edit topics');
    edit.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.plus}"/></svg>`;
    row.append(edit);
    return row;
  }

  // A small labeled button with an icon, for the quick actions under a highlight.
  function pillButton(icon, label, action, title = label) {
    const b = el('button', 'pill');
    b.type = 'button';
    b.title = title;
    b.dataset.action = action;
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
    const span = el('span');
    span.textContent = label;
    b.append(span);
    return b;
  }

  function textButton(label, action) {
    const b = el('button', 'text-btn');
    b.type = 'button';
    b.textContent = label;
    b.dataset.action = action;
    return b;
  }

  // A highlight's text, with its formatting if it has any, inside `parent`: the element
  // that jumps to the highlight. Links in the text open on their own, and a button can't
  // have links in it, so then `parent` isn't announced as one.
  function addPassage(parent, h, terms = []) {
    if (h.image) {
      const caption = el('p', 'caption');
      appendWithHits(caption, h.text || '', terms);
      parent.append(pictureOf(h), ...(h.text ? [caption] : []));
      return;
    }
    const rich = HL.rich.of(h);
    const text = el(rich ? 'div' : 'p', rich ? 'text rich' : 'text');
    text.classList.toggle('open', state.expanded.has(h.id));
    text.classList.toggle('system', !hasLetters(h.text));
    text.dir = 'auto';
    if (rich) {
      text.append(HL.rich.render(rich, { addText: (node, words) => appendWithHits(node, words, terms) }));
      inkInside(text);
    } else {
      const ink = el('span', 'ink');
      appendWithHits(ink, String(h.text || ''), terms);
      text.append(ink);
    }
    parent.append(text);
    if (text.querySelector('a')) parent.setAttribute('role', 'group');
  }

  // The library's typefaces have no Vietnamese and only some rarer Latin letters. A text
  // that needs those is better off in the system's font than in a mix of two.
  function hasLetters(text) {
    return !/[\u0180-\u0191\u0193-\u0217\u021c-\u02af\u1e00-\u1eff]/.test(text || '');
  }

  function writeTitle(node, title, terms = []) {
    node.classList.toggle('system', !hasLetters(title));
    appendWithHits(node, title, terms);
  }

  // The highlight's color, and the ink that reads on it, for .ink and the flashcard.
  function paint(node, h) {
    if (h.bookmark) return; // a bookmark has no color
    const color = HL.colorValue(h.color);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const light = 0.2126 * r + 0.7152 * g + 0.0722 * b; // a color of the user's own can be dark
    node.style.setProperty('--hl', color);
    node.style.setProperty('--on', light > 0.24 ? '#1e1b4b' : light > 0.179 ? '#000' : '#fff');
  }

  // Puts the marker behind formatted text: around each run of words inside a paragraph, a
  // list entry or a quote. Code has a box of its own, which is colored as a whole.
  const BLOCKS = 'p, ul, ol, li, pre, blockquote';
  function inkInside(node) {
    let ink = null;
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE && child.matches(BLOCKS)) {
        ink = null;
        if (child.matches('pre')) child.classList.add('ink-box');
        else inkInside(child);
        continue;
      }
      if (!ink) {
        ink = el('span', 'ink');
        child.before(ink);
      }
      ink.append(child);
    }
  }

  // ---- Saved images ----------------------------------------------------------

  const pictureUrls = new Map(); // highlight id -> blob: address of its picture

  // The picture's address, or '' when its copy isn't on this computer.
  async function pictureUrl(id) {
    if (!pictureUrls.has(id)) {
      const blob = await HL.pictures.get(id).catch(() => null);
      if (!blob) return '';
      if (!pictureUrls.has(id)) pictureUrls.set(id, URL.createObjectURL(blob));
    }
    return pictureUrls.get(id);
  }

  // Lets go of pictures that aren't in the library anymore.
  function dropPictures() {
    const ids = new Set(pages.flatMap((p) => p.highlights.map((h) => h.id)));
    for (const [id, url] of pictureUrls) {
      if (ids.has(id)) continue;
      URL.revokeObjectURL(url);
      pictureUrls.delete(id);
    }
  }

  // The size is set first, so nothing jumps when the picture arrives.
  function pictureOf(h) {
    const img = el('img', 'picture');
    img.alt = HL.labelOf(h);
    if (h.image.width && h.image.height) {
      img.width = h.image.width;
      img.height = h.image.height;
    }
    const known = pictureUrls.get(h.id);
    if (known) img.src = known;
    else {
      pictureUrl(h.id).then((url) => {
        if (url) img.src = url;
        else {
          const missing = el('p', 'picture missing');
          missing.textContent = "This picture's copy is missing";
          img.replaceWith(missing);
        }
      });
    }
    return img;
  }

  // The picture as big as fits, over the library. A click or Esc closes it.
  async function viewPicture(h) {
    const url = await pictureUrl(h.id);
    if (!url) return toast("This picture's copy is missing.");
    const dialog = el('dialog', 'viewer');
    dialog.setAttribute('aria-label', HL.labelOf(h));
    const img = el('img');
    img.src = url;
    img.alt = HL.labelOf(h);
    const close = iconButton('close', 'Close', 'view-close');
    dialog.append(img, close);
    dialog.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  // Pictures can only be pasted as PNG, whatever they are saved as.
  async function copyPicture(h) {
    const png = async () => {
      const blob = await HL.pictures.get(h.id);
      if (blob.type === 'image/png') return blob;
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      canvas.getContext('2d').drawImage(bitmap, 0, 0);
      return canvas.convertToBlob({ type: 'image/png' });
    };
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
      toast('Copied');
    } catch {
      toast("Couldn't copy this image.");
    }
  }

  // Adds text to `parent`, with search matches in <mark class="hit">.
  function appendWithHits(parent, text, terms) {
    if (!terms.length) {
      parent.append(text);
      return;
    }
    const pattern = new RegExp(terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi');
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      parent.append(text.slice(last, match.index));
      const hit = el('mark', 'hit');
      hit.textContent = match[0];
      parent.append(hit);
      last = match.index + match[0].length;
    }
    parent.append(text.slice(last));
  }

  function favicon(page) {
    const img = el('img', 'favicon');
    img.alt = '';
    const url = new URL(chrome.runtime.getURL('/_favicon/'));
    url.searchParams.set('pageUrl', page.url);
    url.searchParams.set('size', '32');
    img.src = url.href;
    img.addEventListener(
      'error',
      () => {
        const letter = el('span', 'favicon avatar');
        letter.textContent = (page.site || '?').charAt(0);
        img.replaceWith(letter);
      },
      { once: true }
    );
    return img;
  }

  // Filter chips: the palette, plus any other color still used by a highlight
  // (a custom color since removed from the palette).
  function buildColorChips() {
    const colors = HL.palette(settings);
    for (const page of pages) {
      for (const h of page.highlights) {
        if (!h.bookmark && HL.isColor(h.color) && !colors.includes(h.color)) colors.push(h.color);
      }
    }
    for (const c of state.colors) if (!colors.includes(c)) state.colors.delete(c);
    $('colors').replaceChildren(
      ...colors.map((name) => {
        const label = HL.colorLabel(name);
        const b = el('button');
        b.type = 'button';
        b.dataset.color = name;
        b.title = `Only ${label}`;
        b.setAttribute('aria-label', `Show ${label} highlights`);
        b.setAttribute('aria-pressed', String(state.colors.has(name)));
        b.style.background = HL.colorValue(name);
        return b;
      }),
      addColorButton('Add your own color', 'add-color')
    );
    $('colors').classList.toggle('filtering', state.colors.size > 0);
  }

  // The topics row under the filters: "All topics", then each topic in use with
  // its count, most used first. Hidden until a highlight has a topic.
  function buildTopicChips() {
    const box = $('topics');
    const list = HL.data.topics(pages);
    if (state.tag && !list.some((t) => t.tag === state.tag)) state.tag = '';
    const focused = box.contains(document.activeElement) ? document.activeElement.dataset.tag : null;
    box.hidden = !list.length;
    const chip = (tag, label, count) => {
      const on = state.tag === tag;
      const b = el('button', 'topic');
      b.type = 'button';
      b.dataset.tag = tag;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.textContent = label;
      if (count) {
        const n = el('span', 'topic-count');
        n.textContent = String(count);
        b.append(n);
      }
      if (on && tag) {
        b.title = 'Show all topics';
        b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.close}"/></svg>`);
      } else if (tag) b.title = `Show only #${tag}`;
      return b;
    };
    box.replaceChildren(chip('', 'All topics'), ...list.map(({ tag, count }) => chip(tag, `#${tag}`, count)));
    if (focused != null) {
      const again = [...box.children].find((b) => b.dataset.tag === focused);
      if (again) again.focus();
    }
  }

  // Shows only highlights with this topic ('' = all), with its chip in view.
  function setTag(tag) {
    state.tag = tag;
    state.timelineLimit = TIMELINE_PAGE;
    render();
    const chip = [...$('topics').children].find((b) => b.dataset.tag === tag);
    if (chip) chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // The website, date and image filters.
  function updateMoreFilters() {
    const list = HL.data.sites(pages);
    if (state.site && !list.some((s) => s.site === state.site)) state.site = '';
    // Rebuilt only when the list changed: a storage change must not close an open menu.
    const options = JSON.stringify(list);
    if ($('filterSite').dataset.options !== options) {
      $('filterSite').dataset.options = options;
      $('filterSite').replaceChildren(new Option('All websites', ''), ...list.map(({ site, count }) => new Option(`${site} (${count})`, site)));
    }
    $('filterSite').value = state.site;
    $('filterSite').hidden = state.view === 'page';
    $('filterSite').classList.toggle('on', !!state.site);
    // Only offered once there's an image to tell apart.
    const images = pages.some((p) => p.highlights.some((h) => h.image));
    if (!images) state.type = '';
    $('filterType').value = state.type;
    $('filterType').hidden = !images;
    $('filterType').classList.toggle('on', !!state.type);
    $('filterDate').value = state.date.preset;
    $('filterDate').classList.toggle('on', dateFiltering());
    $('dates').hidden = state.date.preset !== 'custom';

    updateFilterButton();
  }

  // The filters that are on, except the search: { name, label, color?, clear() }.
  function activeFilters() {
    const list = [...state.colors].map((color) => ({ name: `color ${HL.colorLabel(color)}`, label: '', color, clear: () => state.colors.delete(color) }));
    if (state.tag) list.push({ name: `topic ${state.tag}`, label: `#${state.tag}`, clear: () => (state.tag = '') });
    if (siteFilter()) list.push({ name: `website ${state.site}`, label: state.site, clear: () => (state.site = '') });
    if (dateFiltering()) {
      const { preset, start, end } = state.date;
      const label = preset === 'custom' ? [start && `from ${start}`, end && `to ${end}`].filter(Boolean).join(' ') : HL.data.DATE_PRESETS.find(([value]) => value === preset)[1];
      list.push({ name: `date ${label}`, label, clear: clearDates });
    }
    if (state.type) list.push({ name: state.type, label: state.type === 'image' ? 'Images only' : 'Text only', clear: () => (state.type = '') });
    return list;
  }

  // The filter button says how many are on. While the filters are closed they're listed
  // under the views, each with a click to take it off.
  function updateFilterButton() {
    const on = activeFilters();
    const button = $('filterButton');
    button.classList.toggle('on', on.length > 0);
    button.dataset.count = on.length || '';
    button.setAttribute('aria-label', on.length ? `Filter (${on.length} on)` : 'Filter');
    button.setAttribute('aria-expanded', String(!$('filters').hidden));
    $('clearFilters').hidden = !on.length;
    $('active').hidden = !on.length || !$('filters').hidden;
    $('active').replaceChildren(
      ...on.map(({ name, label, color, clear }) => {
        const b = el('button', 'active-filter');
        b.type = 'button';
        b.title = `Take off the filter: ${name}`;
        b.setAttribute('aria-label', b.title);
        if (color) {
          const dot = el('span', 'dot');
          dot.style.background = HL.colorValue(color);
          b.append(dot);
        }
        b.append(label);
        b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.close}"/></svg>`);
        b.addEventListener('click', () => {
          clear();
          state.timelineLimit = TIMELINE_PAGE;
          buildColorChips();
          render();
        });
        return b;
      })
    );
  }

  function clearDates() {
    state.date = { preset: '', start: '', end: '' };
    $('dateStart').value = $('dateEnd').value = '';
  }

  // Everything but the search.
  function clearFilters() {
    state.colors.clear();
    state.tag = state.site = state.type = '';
    clearDates();
    state.timelineLimit = TIMELINE_PAGE;
    buildColorChips();
    render();
  }

  function addColorButton(label, action) {
    const b = el('button', 'add');
    b.type = 'button';
    b.dataset.action = action;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.plus}"/></svg>`;
    return b;
  }

  // ---- Choosing what to show -----------------------------------------------

  let openedPanel = null; // the small panel that's open, if any: { panel, anchor }

  // A switch for each detail of a highlight. The library behind it changes right away.
  function openFieldsPanel(anchor) {
    closePanel();
    const panel = el('div', 'color-panel fields-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Choose what to show');
    const title = el('p', 'cp-title');
    title.textContent = 'Choose what to show';
    const list = el('div', 'fields');
    for (const field of HL.FIELDS) {
      const [name, detail] = FIELD_LABELS[field];
      const row = el('label', 'field');
      const box = el('input');
      box.type = 'checkbox';
      box.name = field;
      box.checked = !settings.hiddenFields.includes(field);
      const text = el('span');
      text.textContent = name;
      row.append(box, text);
      if (detail) {
        const more = el('small');
        more.textContent = detail;
        text.append(more);
      }
      list.append(row);
    }
    const foot = el('div', 'fields-foot');
    const hint = el('p', 'cp-note');
    hint.textContent = 'Only for the library. Exports always have everything.';
    const all = el('button', 'link-btn');
    all.type = 'button';
    all.textContent = 'Show all';
    foot.append(hint, all);
    panel.append(title, list, foot);

    const boxes = [...list.querySelectorAll('input')];
    const update = () => {
      all.disabled = boxes.every((box) => box.checked);
      saveHiddenFields(boxes.filter((box) => !box.checked).map((box) => box.name));
    };
    all.disabled = boxes.every((box) => box.checked);
    list.addEventListener('change', update);
    all.addEventListener('click', () => {
      for (const box of boxes) box.checked = true;
      boxes[0].focus(); // the button is about to be disabled
      update();
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closePanel();
      anchor.focus();
    });

    document.body.append(panel);
    placePanel(panel, anchor.getBoundingClientRect());
    openedPanel = { panel, anchor };
    boxes[0].focus();
  }

  async function saveHiddenFields(hiddenFields) {
    settings = HL.cleanSettings({ ...settings, hiddenFields });
    render();
    await HL.setSettings({ hiddenFields });
  }

  // ---- Your own colors -----------------------------------------------------

  // A small panel to add a custom color (suggestions, the color picker or a typed
  // code) and, from the filter row, to remove ones you added. `onAdd(hex)` runs
  // after the color is saved to the palette.
  function openColorPanel(anchor, { manage = false, onAdd = null } = {}, rect = anchor.getBoundingClientRect()) {
    closePanel();
    const custom = HL.customColors(settings);
    const taken = HL.palette(settings).map(HL.colorValue);
    const panel = el('div', 'color-panel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Add your own color');

    const title = el('p', 'cp-title');
    title.textContent = 'Add your own color';
    panel.append(title);

    if (manage && custom.length) {
      const mine = el('div', 'cp-mine');
      const label = el('span', 'cp-label');
      label.textContent = 'Your colors';
      const row = el('div', 'cp-row');
      for (const color of custom) {
        const chip = el('span', 'cp-chip');
        chip.style.background = color;
        chip.title = color.toUpperCase();
        const remove = el('button', 'cp-remove');
        remove.type = 'button';
        remove.dataset.remove = color;
        remove.title = `Remove ${color.toUpperCase()}`;
        remove.setAttribute('aria-label', `Remove ${color.toUpperCase()}`);
        remove.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.close}"/></svg>`;
        chip.append(remove);
        row.append(chip);
      }
      mine.append(label, row);
      panel.append(mine);
    }

    if (custom.length >= HL.MAX_CUSTOM_COLORS) {
      const full = el('p', 'cp-note');
      full.textContent = `You have ${HL.MAX_CUSTOM_COLORS} colors of your own. Remove one to add another.`;
      panel.append(full);
    } else {
      const choices = HL.SUGGESTED_COLORS.filter((c) => !taken.includes(c));
      const suggestions = el('div', 'cp-row cp-suggestions');
      for (const color of choices) {
        const b = el('button');
        b.type = 'button';
        b.dataset.suggest = color;
        b.title = color.toUpperCase();
        b.setAttribute('aria-label', `Use ${color.toUpperCase()}`);
        b.style.background = color;
        suggestions.append(b);
      }
      const form = el('form', 'cp-form');
      form.noValidate = true;
      form.innerHTML =
        '<input type="color" aria-label="Pick a color" />' +
        '<input type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Color code" />' +
        '<button type="submit" class="text-btn primary">Add</button>';
      const error = el('p', 'cp-error');
      error.setAttribute('role', 'alert');
      error.hidden = true;
      if (choices.length) panel.append(suggestions);
      panel.append(form, error);

      const [picker, code] = form.querySelectorAll('input');
      const setDraft = (color, typed = false) => {
        const hex = HL.parseHex(color);
        if (hex) picker.value = hex;
        if (!typed) code.value = (hex || color).toUpperCase();
        for (const b of suggestions.children) b.setAttribute('aria-pressed', String(b.dataset.suggest === hex));
        error.hidden = true;
        code.removeAttribute('aria-invalid');
      };
      const fail = (message) => {
        error.textContent = message;
        error.hidden = false;
        code.setAttribute('aria-invalid', 'true');
        code.focus();
      };
      suggestions.addEventListener('click', (e) => {
        const b = e.target.closest('[data-suggest]');
        if (b) setDraft(b.dataset.suggest);
      });
      picker.addEventListener('input', () => setDraft(picker.value));
      code.addEventListener('input', () => setDraft(code.value, true));
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const hex = HL.parseHex(code.value);
        if (!hex) return fail('Enter a color code like #C4B5FD.');
        if (HL.palette(settings).map(HL.colorValue).includes(hex)) return fail("That color's already in your colors.");
        await saveCustomColors([...HL.customColors(settings), hex]);
        closePanel();
        if (onAdd) await onAdd(hex);
      });
      setDraft(choices[0] || '#c4b5fd');
    }

    panel.addEventListener('click', async (e) => {
      const remove = e.target.closest('[data-remove]');
      if (!remove) return;
      await saveCustomColors(HL.customColors(settings).filter((c) => c !== remove.dataset.remove));
      // Show the updated list in the same place; the filter row's "+" was redrawn.
      const fresh = manage ? $('colors').querySelector('.add') : anchor;
      openColorPanel(fresh && fresh.isConnected ? fresh : anchor, { manage, onAdd }, rect);
    });
    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closePanel();
      if (anchor.isConnected) anchor.focus();
    });

    document.body.append(panel);
    placePanel(panel, rect);
    anchor.setAttribute('aria-expanded', 'true');
    openedPanel = { panel, anchor };
    const code = panel.querySelector('input[type=text]');
    if (code) {
      code.focus();
      code.select();
    }
  }

  // Under the button that opened it (above when there's no room), inside the window.
  function placePanel(panel, rect) {
    const { width, height } = panel.getBoundingClientRect();
    let top = rect.bottom + 8;
    if (top + height > innerHeight - 8) top = Math.max(8, rect.top - height - 8);
    const left = Math.min(Math.max(8, rect.right - width), innerWidth - width - 8);
    panel.style.top = `${top}px`;
    panel.style.left = `${Math.max(8, left)}px`;
  }

  function closePanel() {
    if (!openedPanel) return;
    openedPanel.panel.remove();
    // The menu button's state is about its menu, not about this panel.
    if (openedPanel.anchor !== $('menuButton')) openedPanel.anchor.setAttribute('aria-expanded', 'false');
    openedPanel = null;
  }

  // Saves the custom colors. A removed default color falls back to yellow;
  // highlights in a removed color keep it.
  async function saveCustomColors(list) {
    const patch = { customColors: list };
    if (!HL.isColor(settings.defaultColor) || (HL.parseHex(settings.defaultColor) && !list.includes(settings.defaultColor))) {
      patch.defaultColor = HL.DEFAULT_SETTINGS.defaultColor;
    }
    settings = HL.cleanSettings(await HL.setSettings(patch));
    buildColorChips();
  }

  function iconButton(icon, label, action) {
    const b = el('button', 'icon-btn');
    b.type = 'button';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.dataset.action = action;
    b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[icon]}"/></svg>`;
    return b;
  }

  // A page with a marked line and the pen that marked it, for the first empty library.
  const MARKED_PAGE =
    '<svg class="empty-art" viewBox="0 0 160 116" aria-hidden="true">' +
    '<rect class="sheet" x="18" y="6" width="104" height="104" rx="12"/>' +
    '<path class="words" d="M34 28h52M34 44h72M34 76h72M34 92h40"/>' +
    '<path class="stroke" d="M32 60h70"/><path class="marked" d="M34 60h64"/>' +
    '<g transform="translate(101 60) rotate(38)"><path class="nib" d="M-5 0 -2-13h9L8-5z"/><path class="pen" d="M-5-13h15l3-9v-34a4 4 0 0 0-4-4H-4a4 4 0 0 0-4 4v34z"/><path class="band" d="M-8-30h21v7H-8z"/></g></svg>';

  function empty(message, icon = 'highlighter', heading = '') {
    const box = el('div', 'empty');
    if (icon === 'highlighter') box.innerHTML = MARKED_PAGE;
    else {
      const tile = el('span', 'empty-icon');
      tile.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[icon]}"/></svg>`;
      box.append(tile);
    }
    if (heading) {
      const title = el('h2');
      title.textContent = heading;
      box.append(title);
    }
    const p = el('p');
    p.textContent = message;
    box.append(p);
    return box;
  }

  // Like empty(), when it's the search or a filter that hides everything.
  function noMatch(message = 'No highlights match your search or filters.', icon = 'search') {
    const box = empty(message, icon);
    box.append(textButton('Clear search and filters', 'clear-filters'));
    return box;
  }

  function el(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function ago(time) {
    return HL.ago(time);
  }

  // "Today", "Yesterday", a weekday within the last week, then a date.
  const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
  const DATE = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' });
  const DATE_YEAR = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  function dayLabel(time) {
    if (!time) return 'Earlier';
    const date = new Date(time);
    const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOf(new Date()) - startOf(date)) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return WEEKDAY.format(date);
    return date.getFullYear() === new Date().getFullYear() ? DATE.format(date) : DATE_YEAR.format(date);
  }

  function timeOfDay(time) {
    return time ? TIME.format(time) : '';
  }

  function plural(n) {
    return n === 1 ? '' : 's';
  }

  // ---- Actions -------------------------------------------------------------

  async function onAction(e) {
    if (e.target.closest('.rich a')) return; // a link in the highlighted text: the browser opens it
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const holder = target.closest('[data-key]');
    const key = holder ? holder.dataset.key : null;
    const itemEl = target.closest('[data-id]');
    const id = itemEl ? itemEl.dataset.id : null;

    switch (action) {
      case 'open':
        if (itemEl.classList.contains('orphan')) toast("That highlight isn't on the page right now.");
        else await openHighlight(key, id);
        break;
      case 'open-page':
        e.preventDefault();
        if (!isCurrent(key)) await chrome.tabs.create({ url: findPage(key).url });
        break;
      case 'toggle':
        if (state.collapsed.has(key)) state.collapsed.delete(key);
        else state.collapsed.add(key);
        render();
        break;
      case 'collapse-all':
      case 'expand-all':
        for (const k of target.dataset.keys.split('\n')) {
          if (action === 'collapse-all') state.collapsed.add(k);
          else state.collapsed.delete(k);
        }
        render();
        break;
      case 'pick': {
        const open = !itemEl.classList.contains('picking');
        closePickers();
        itemEl.classList.toggle('picking', open);
        break;
      }
      case 'color':
        closePickers();
        await HL.mutatePage(key, (list) => list.map((h) => (h.id === id ? { ...h, color: target.dataset.color } : h)));
        break;
      case 'add-color-item':
        // Add a color of your own and use it for this highlight.
        if (openedPanel && openedPanel.anchor === target) {
          closePanel();
          break;
        }
        openColorPanel(target, {
          onAdd: async (hex) => {
            closePickers();
            await HL.mutatePage(key, (list) => list.map((h) => (h.id === id ? { ...h, color: hex } : h)));
          }
        });
        break;
      case 'note':
      case 'question':
      case 'answer':
      case 'tags':
        await editField(key, id, action);
        break;
      case 'tag-filter':
        setTag(state.tag === target.dataset.tag ? '' : target.dataset.tag);
        window.scrollTo({ top: 0 });
        break;
      case 'tag-suggest': {
        // Add a topic already in use to the topics box.
        const area = target.closest('.note-editor').querySelector('textarea');
        const typed = area.value.replace(/[\s,]+$/, '');
        area.value = typed ? `${typed}, ${target.dataset.tag}, ` : `${target.dataset.tag}, `;
        area.dispatchEvent(new Event('input'));
        area.focus();
        area.setSelectionRange(area.value.length, area.value.length);
        break;
      }
      case 'learn': {
        // Learn more (then ask the question), or Got it (move to Learned).
        const h = findHighlight(key, id);
        if (!h) break;
        if (HL.learnStateOf(h) === 'learn') {
          await updateHighlight(key, id, (x) => HL.withLearnState(x, 'learned'));
          toast(HL.questionOf(h) ? 'Learned. Review it tomorrow' : 'Moved to Learned', () => updateHighlight(key, id, (x) => HL.withLearnState(x, 'learn')));
          break;
        }
        await updateHighlight(key, id, (x) => HL.withLearnState(x, 'learn'));
        await editField(key, id, 'question');
        break;
      }
      case 'learn-again': {
        const before = findHighlight(key, id);
        const { learnedAt, review } = before || {};
        await updateHighlight(key, id, (x) => HL.withLearnState(x, 'learn'));
        toast('Moved back to To learn', () => updateHighlight(key, id, (x) => HL.withLearnState({ ...x, learnedAt, review }, 'learned')));
        break;
      }
      case 'unlearn': {
        const before = findHighlight(key, id);
        await updateHighlight(key, id, (x) => HL.withLearnState(x, 'none'));
        if (before) {
          const keep = { question: before.question, answer: before.answer, learnedAt: before.learnedAt, review: before.review };
          toast('Removed from Learned', () => updateHighlight(key, id, (x) => ({ ...x, ...keep })));
        }
        break;
      }
      case 'learn-view':
      case 'review-learned':
        state.learnView = target.dataset.view || 'done';
        state.timelineLimit = TIMELINE_PAGE;
        session = null; // opening Review starts a new round
        render();
        break;
      case 'review-show':
        showAnswer();
        break;
      case 'review-grade':
        await gradeCard(target.dataset.result);
        break;
      case 'review-undo':
        await undoGrade();
        break;
      case 'review-start':
      case 'review-practice':
        startSession(action === 'review-practice');
        focusNext = true;
        render();
        break;
      case 'note-save':
        await saveNote();
        break;
      case 'note-cancel':
        cancelNote();
        break;
      case 'copy': {
        const h = findHighlight(key, id);
        if (h.image) await copyPicture(h);
        else await copy(HL.rich.forClipboard(h));
        break;
      }
      case 'view':
        await viewPicture(findHighlight(key, id));
        break;
      case 'delete':
        await deleteHighlights(key, [id]);
        break;
      case 'show-more': {
        // Changed in place, so the button keeps its focus.
        const text = target.previousElementSibling.querySelector('.text');
        const open = text.classList.toggle('open');
        if (open) state.expanded.add(id);
        else state.expanded.delete(id);
        labelShowMore(target, open);
        break;
      }
      case 'clear-filters':
        state.query = $('search').value = '';
        clearFilters();
        break;
      case 'copy-page':
        await copy({ text: HL.data.toMarkdown([visiblePage(key)]) });
        break;
      case 'delete-page':
        await deleteHighlights(
          key,
          visiblePage(key).highlights.map((h) => h.id)
        );
        break;
      case 'more':
        state.timelineLimit += TIMELINE_PAGE;
        render();
        break;
    }
  }

  // On the current tab's page: scroll to it. Elsewhere: open the page in a new
  // tab and keep asking it to scroll until the highlight has been restored.
  async function openHighlight(key, id) {
    if (isCurrent(key)) {
      const res = await send(current.tabId, { type: HL.MSG.SCROLL_TO, id });
      if (!res || !res.ok) toast("That highlight isn't on the page right now.");
      return;
    }
    const page = findPage(key);
    if (!page) return;
    const tab = await chrome.tabs.create({ url: page.url });
    const until = Date.now() + 15000;
    while (Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const res = await send(tab.id, { type: HL.MSG.SCROLL_TO, id });
      if (res && res.ok) return;
    }
  }

  function findHighlight(key, id) {
    const page = findPage(key);
    return page && page.highlights.find((h) => h.id === id);
  }

  // Opens the text box for a highlight's note, Learn more question or what was
  // learned, saving any other open box first.
  async function editField(key, id, field) {
    const edit = state.editing;
    if (edit && edit.id === id && edit.key === key && edit.field === field) return;
    if (edit) await saveNote(); // keep what was typed in another box
    const h = findHighlight(key, id);
    const read = { note: HL.noteOf, question: HL.questionOf, answer: HL.answerOf, tags: (x) => HL.tagsOf(x).join(', ') }[field];
    state.editing = { key, id, field, draft: read(h) };
    render();
  }

  // Saves the open text box to its field.
  async function saveNote() {
    const edit = state.editing;
    if (!edit) return;
    state.editing = null;
    const write =
      { note: HL.withNote, question: HL.withQuestion, answer: HL.withAnswer, tags: (h, draft) => HL.withTags(h, HL.parseTags(draft)) }[edit.field] ||
      HL.withNote;
    await updateHighlight(edit.key, edit.id, (h) => write(h, edit.draft));
  }

  // Saves a change to one highlight, then shows it right away rather than after the
  // storage-change reload.
  async function updateHighlight(key, id, update) {
    const change = (h) => (h.id === id ? update(h) : h);
    await HL.mutatePage(key, (list) => list.map(change));
    const stored = pages.find((p) => p.key === key);
    if (stored) stored.highlights = stored.highlights.map(change);
    if (isCurrent(key)) current.highlights = current.highlights.map(change);
    render();
  }

  function cancelNote() {
    if (!state.editing) return;
    state.editing = null;
    render();
  }

  async function deleteHighlights(key, ids) {
    const page = findPage(key);
    const drop = new Set(ids);
    let removed = [];
    await HL.mutatePage(key, (list) => {
      removed = list.filter((h) => drop.has(h.id));
      return list.filter((h) => !drop.has(h.id));
    });
    if (!removed.length) return;
    const meta = page ? { url: page.url, title: page.title } : undefined;
    // Undo has to be gone before background.js deletes the pictures (tidyPicturesSoon).
    toast(`Deleted ${removed.length} highlight${plural(removed.length)}`, () =>
      HL.mutatePage(key, (list) => HL.data.mergeHighlights(list, removed).list, meta)
    );
  }

  async function copy({ text, html }) {
    try {
      await HL.copy(text, html);
      toast('Copied');
    } catch {
      toast("Couldn't copy to the clipboard.");
    }
  }

  function closePickers() {
    document.querySelectorAll('.item.picking').forEach((li) => li.classList.remove('picking'));
  }

  // ---- Export / import -----------------------------------------------------

  // PDF, HTML and Markdown all export what this view shows: its pages, with the
  // search and filters applied. A backup always holds everything.
  function exportPages() {
    const source = state.view === 'page' ? (isCurrentAvailable() ? [currentPage()] : []) : pages;
    return HL.data.filterAndSort(source, filters()).pages;
  }

  function exportFilters() {
    return HL.data.describeFilters({ ...filters(), date: state.date });
  }

  // The line at the top of the menu: what those three will export.
  function updateMenuNote() {
    const n = exportPages().reduce((sum, p) => sum + p.highlights.length, 0);
    const all = state.view !== 'page' && state.view !== 'learn' && !filtering();
    $('menuNote').textContent = !n ? 'Nothing here to export' : all ? `Exports all ${n} highlight${plural(n)}` : `Exports the ${n} highlight${plural(n)} shown`;
    for (const b of $('menu').querySelectorAll('[data-command="export-pdf"], [data-command="export-html"], [data-command="export-md"]')) b.disabled = !n;
    $('menu').querySelector('[data-command="export-json"]').disabled = !pages.length;
  }

  function exportMarkdown() {
    const shown = exportPages();
    if (!shown.length) return toast('Nothing to export.');
    const only = exportFilters();
    const header = `# Highlights\n\nExported ${new Date().toLocaleString()}${only.length ? ` (${only.join(', ')})` : ''}\n\n`;
    download(`highlights-${today()}.md`, header + HL.data.toMarkdown(shown), 'text/markdown');
  }

  async function exportHtml() {
    const shown = exportPages();
    if (!shown.length) return toast('Nothing to export.');
    const only = exportFilters();
    await withPictures(shown, (pictures) => download(`highlights-${today()}.html`, HL.data.toHtml(shown, { filters: only, pictures }), 'text/html'));
  }

  // Reads the saved images on these pages for an export, which has to hold them itself.
  async function withPictures(list, save) {
    try {
      save(await HL.pictures.dataUrlsOf(list));
    } catch (err) {
      console.warn('[Highlight] could not export:', err);
      toast('Too many or too big images to export at once. Filter first, or leave some out.');
    }
  }

  // Opens the highlights in a tab of their own (library/print.html), which brings up
  // Chrome's print window; "Save as PDF" is one of its printers. The tab reads the
  // highlights itself. What to show goes through storage.session, which only lives in
  // memory: in the address it would end up in the browser history.
  async function exportPdf() {
    if (!exportPages().length) return toast('Nothing to export.');
    const id = crypto.randomUUID();
    const job = { page: state.view === 'page' ? current.key : null, filters: filters(), only: exportFilters() };
    await chrome.storage.session.set({ [`print:${id}`]: job });
    await chrome.tabs.create({ url: chrome.runtime.getURL(`library/print.html#${id}`) });
  }

  async function exportBackup() {
    if (!pages.length) return toast('Nothing to export.');
    const all = pages;
    await withPictures(all, (pictures) =>
      download(`highlight-backup-${today()}.json`, JSON.stringify(HL.data.toBackup(all, Date.now(), pictures), null, 2), 'application/json')
    );
  }

  async function importBackup(file) {
    let incoming;
    try {
      incoming = HL.data.parseBackup(await file.text());
    } catch (err) {
      return toast(err.message);
    }
    let added = 0;
    let skipped = 0;
    const touched = new Set();
    const bookmarkPages = new Set(); // pages where an older bookmark was dropped
    for (const page of incoming) {
      const known = pages.some((p) => p.key === page.key);
      // The pictures first, so they're there when their highlights show up.
      for (const [id, data] of Object.entries(page.pictures)) {
        const blob = HL.pictures.fromDataUrl(data);
        if (blob && !(await HL.pictures.get(id))) await HL.pictures.put(id, blob);
      }
      await HL.mutatePage(
        page.key,
        (list) => {
          const result = HL.data.mergeHighlights(list, page.highlights);
          added += result.added;
          skipped += result.skipped;
          if (result.added) touched.add(page.key);
          if (result.droppedBookmarks) bookmarkPages.add(page.key);
          return result.list;
        },
        known ? undefined : { url: page.url, title: page.title }
      );
    }
    const n = bookmarkPages.size;
    toast(
      `Added ${added} highlight${plural(added)} on ${touched.size} page${plural(touched.size)}` +
        (skipped ? `, skipped ${skipped} already present.` : '.') +
        (n ? ` Kept only the newest bookmark on ${n} page${plural(n)}.` : '')
    );
  }

  function isCurrentAvailable() {
    return !!current && !current.unavailable;
  }

  function download(filename, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = el('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ---- Toast ---------------------------------------------------------------

  let toastTimer = null;
  let undoAction = null;

  function toast(message, undo) {
    $('toastText').textContent = message;
    undoAction = undo || null;
    $('toastUndo').hidden = !undo;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? 6000 : 2500);
  }

  function hideToast() {
    $('toast').hidden = true;
    undoAction = null;
  }

  // ---- Events --------------------------------------------------------------

  function bindEvents() {
    $('content').addEventListener('click', onAction);
    $('content').addEventListener('keydown', (e) => {
      if (e.target.matches('.note-editor textarea')) {
        // Ctrl/Cmd+Enter saves; in the one-line topics box, Enter does.
        const oneLine = !!e.target.closest('.note-editor.tags') && !e.shiftKey;
        if (e.key === 'Enter' && !e.isComposing && (e.ctrlKey || e.metaKey || oneLine)) {
          e.preventDefault();
          saveNote();
        }
        return; // Escape is handled below, on document
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.item-main, .learn-passage')) {
        e.preventDefault();
        onAction(e);
      }
    });

    document.querySelector('.views').addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]');
      if (!b) return;
      state.view = b.dataset.view;
      state.timelineLimit = TIMELINE_PAGE;
      session = null;
      render();
    });

    let searchTimer = null;
    $('search').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.query = e.target.value;
        state.timelineLimit = TIMELINE_PAGE;
        render();
      }, 120);
    });

    $('colors').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.action === 'add-color') {
        if (openedPanel && openedPanel.anchor === b) closePanel();
        else openColorPanel(b, { manage: true, onAdd: (hex) => toast(`Added ${hex.toUpperCase()} to your colors`) });
        return;
      }
      const on = !state.colors.has(b.dataset.color);
      if (on) state.colors.add(b.dataset.color);
      else state.colors.delete(b.dataset.color);
      b.setAttribute('aria-pressed', String(on));
      $('colors').classList.toggle('filtering', state.colors.size > 0);
      render();
    });

    $('topics').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-tag]');
      if (b) setTag(b.dataset.tag === state.tag ? '' : b.dataset.tag);
    });

    $('sort').addEventListener('change', (e) => {
      state.sort = e.target.value;
      render();
    });

    $('filterDate').replaceChildren(...HL.data.DATE_PRESETS.map(([value, label]) => new Option(label, value)));
    $('filterButton').addEventListener('click', () => {
      filtersOpen = !filtersOpen;
      localStorage.setItem('filtersOpen', filtersOpen ? '1' : '');
      showFilters();
    });
    addEventListener('resize', () => {
      if (isWide() !== document.body.classList.contains('wide')) arrange();
    });
    const refilter = () => {
      state.timelineLimit = TIMELINE_PAGE;
      render();
    };
    $('filterSite').addEventListener('change', (e) => {
      state.site = e.target.value;
      refilter();
    });
    $('filterDate').addEventListener('change', (e) => {
      state.date = { ...state.date, preset: e.target.value };
      refilter();
      if (state.date.preset === 'custom') $('dateStart').focus();
    });
    $('filterType').addEventListener('change', (e) => {
      state.type = e.target.value;
      refilter();
    });
    $('dates').addEventListener('change', () => {
      state.date = { preset: 'custom', start: $('dateStart').value, end: $('dateEnd').value };
      refilter();
    });
    $('clearFilters').addEventListener('click', () => {
      clearFilters();
      (isWide() ? $('search') : $('filterButton')).focus(); // the Clear button is gone now
    });

    $('openTab').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html') }));

    const setMenu = (open) => {
      if (open) updateMenuNote();
      $('menu').hidden = !open;
      $('menuButton').setAttribute('aria-expanded', String(open));
    };
    $('menuButton').addEventListener('click', () => setMenu($('menu').hidden));
    $('menu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-command]');
      if (!b) return;
      setMenu(false);
      if (b.dataset.command === 'export-pdf') exportPdf();
      else if (b.dataset.command === 'export-html') exportHtml();
      else if (b.dataset.command === 'export-md') exportMarkdown();
      else if (b.dataset.command === 'export-json') exportBackup();
      else if (b.dataset.command === 'import') $('importFile').click();
      else if (b.dataset.command === 'fields') openFieldsPanel($('menuButton'));
      else if (b.dataset.command === 'guide') chrome.tabs.create({ url: chrome.runtime.getURL('guide/guide.html') });
      else if (b.dataset.command === 'suggest') chrome.tabs.create({ url: HL.suggestUrl() });
    });
    $('importFile').addEventListener('change', (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (file) importBackup(file);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu')) setMenu(false);
      if (!e.target.closest('.item.picking')) closePickers();
      if (openedPanel && !e.target.closest('.color-panel, [data-action^="add-color"], [data-command="fields"]')) closePanel();
    });
    // Reviewing: Space or Enter shows the answer, then 1, 2 and 3 say how it went.
    document.addEventListener('keydown', (e) => {
      if (!reviewing() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, textarea, select')) return;
      if (!session.shown) {
        // On a button, Space and Enter already click it.
        if ((e.key !== ' ' && e.key !== 'Enter') || e.target.closest('button, a, [role="button"]')) return;
        e.preventDefault();
        showAnswer();
        return;
      }
      const result = { 1: 'forgot', 2: 'hard', 3: 'good' }[e.key];
      if (result && $('content').querySelector(`[data-result="${result}"]`)) gradeCard(result);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      setMenu(false);
      closePickers();
      closePanel();
      cancelNote();
    });

    $('toastUndo').addEventListener('click', async () => {
      const undo = undoAction;
      hideToast();
      if (undo) await undo();
    });

    // Live updates: highlights added or edited anywhere, and (side panel) tab switches.
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (Object.keys(changes).some((k) => k.startsWith(HL.PAGE_KEY_PREFIX) || k === HL.SETTINGS_KEY)) scheduleReload();
    });
    if (!inTab) {
      chrome.tabs.onActivated.addListener(scheduleReload);
      chrome.tabs.onUpdated.addListener((_tabId, info) => {
        if (info.status === 'complete') scheduleReload();
      });
      window.addEventListener('focus', scheduleReload);
    }
  }

  // Start last, once every const above is initialized.
  arrange();
  bindEvents();
  await reload();
  // Website sync, if it's on: brings in what changed there, now and when coming back to this
  // tab, and sends anything that couldn't be sent before.
  const syncNow = () => document.hidden || chrome.runtime.sendMessage({ type: HL.MSG.SYNC_NOW }).catch(() => {});
  syncNow();
  document.addEventListener('visibilitychange', syncNow);
})();
