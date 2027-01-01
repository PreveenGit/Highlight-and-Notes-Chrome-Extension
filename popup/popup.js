// Popup: this page's highlights at a glance, and the settings (on a screen of their
// own), including the user's own highlight colors. It talks to the page's content
// script, so it needs no "tabs" permission.
(async () => {
  const HL = globalThis.HL;
  const $ = (id) => document.getElementById(id);

  const ICONS = {
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    flame:
      'M19.48 12.35c-1.57-4.08-7.16-4.3-5.81-10.23.1-.44-.37-.78-.75-.55C9.29 3.71 6.68 8 8.87 13.62c.18.46-.36.89-.75.59-1.81-1.37-2-3.34-1.84-4.75.06-.52-.62-.77-.91-.34C4.69 10.16 4 11.84 4 14.37c.38 5.6 5.11 7.32 6.81 7.54 2.43.31 5.06-.14 6.95-1.87 2.08-1.93 2.84-5.01 1.72-7.69zm-9.28 5.03c1.44-.35 2.18-1.39 2.38-2.31.33-1.43-.96-2.83-.09-5.09.33 1.87 3.27 3.04 3.27 5.08.08 2.53-2.66 4.7-5.56 2.32z',
    chevron: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z'
  };

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let page = null;
  let clearArmed = false;
  let settings = await HL.getSettings();
  const pictureUrls = new Map(); // saved images shown: highlight id -> blob: address

  renderPower();
  renderColors();
  renderToolbarSettings();
  renderGoalSetting();
  renderShortcuts();
  await refresh();

  function send(msg) {
    return chrome.tabs.sendMessage(tab.id, msg);
  }

  function svg(path) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    el.setAttribute('viewBox', '0 0 24 24');
    el.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', path);
    el.append(p);
    return el;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // ---- On and off ------------------------------------------------------------

  // Off keeps Highlight quiet on every page (see isOn in content/main.js). This popup
  // and the library still work, so saved highlights can be read and managed.
  function renderPower() {
    const on = settings.enabled;
    $('enabled').checked = on;
    $('power').classList.toggle('off', !on);
    $('powerTitle').textContent = on ? 'Highlighting is on' : 'Highlighting is off';
    $('powerHint').hidden = on;
    $('screenshot').disabled = !on;
    $('emptyHint').textContent = on ? 'Select some text to start.' : 'Turn highlighting on, then select some text.';
  }

  $('enabled').addEventListener('change', async (e) => {
    settings = HL.cleanSettings(await HL.setSettings({ enabled: e.target.checked }));
    renderPower();
    await HL.showOnIcon(settings);
  });

  // ---- This page -----------------------------------------------------------

  async function refresh() {
    try {
      page = await send({ type: HL.MSG.LIST });
    } catch {
      page = null; // no content script on this tab
    }
    $('unavailable').hidden = !!page;
    $('page').hidden = !page;
    $('site').textContent = page ? HL.data.siteOf(page.url) : '';
    if (page) renderPage();
    if (page) $('reader').querySelector('span').textContent = page.reader ? 'Close reader mode' : 'Reader mode';
    await renderProgress();
  }

  // ---- Progress --------------------------------------------------------------

  // "4-day streak" and today against the daily goal, from every page's highlights.
  // Hidden until there is a highlight somewhere. Below it, the flashcards due today.
  async function renderProgress() {
    let pages;
    try {
      pages = HL.data.toPages(await chrome.storage.local.get(null));
    } catch {
      return;
    }
    const due = HL.data.deck(pages).due.length;
    $('review').hidden = !due;
    $('reviewText').textContent = `${due} card${due === 1 ? '' : 's'} to review`;

    const strip = $('progress');
    strip.hidden = !pages.length;
    if (!pages.length) return;
    const goal = settings.dailyGoal;
    const { streak, today } = HL.data.progress(pages, { goal });

    const flame = el('span', 'streak-icon');
    flame.classList.toggle('cold', !streak.current);
    flame.append(svg(ICONS.flame));
    const text = el('span', 'strip-text');
    const title = streak.current ? `${streak.current}-day streak` : 'Start a streak today';
    const sub = HL.data.streakNote(streak);
    text.append(el('strong', '', title), el('span', '', sub));

    const meter = el('span', 'goal');
    let goalText;
    if (goal) {
      meter.classList.toggle('met', today.goalMet);
      const r = 9;
      const length = 2 * Math.PI * r;
      const done = Math.min(1, today.total / goal);
      const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ring.setAttribute('viewBox', '0 0 24 24');
      ring.setAttribute('class', 'goal-ring');
      ring.setAttribute('aria-hidden', 'true');
      ring.innerHTML =
        `<circle class="track" cx="12" cy="12" r="${r}"/>` +
        (done ? `<circle class="fill" cx="12" cy="12" r="${r}" stroke-dasharray="${(done * length).toFixed(2)} ${length.toFixed(2)}"/>` : '') +
        // The ring is turned -90deg in CSS; the check is turned back and shrunk into its middle.
        (today.goalMet ? `<path class="check" transform="rotate(90 12 12) translate(6 6) scale(.5)" d="${ICONS.check}"/>` : '');
      goalText = `${today.total} of ${goal} today`;
      meter.append(ring, el('span', '', goalText));
    } else {
      goalText = `${today.total} today`;
      meter.append(el('strong', '', String(today.total)), ' today');
    }
    const arrow = svg(ICONS.chevron);
    arrow.classList.add('strip-arrow');
    strip.replaceChildren(flame, text, meter, arrow);
    strip.setAttribute('aria-label', `${title}. ${goalText}${today.goalMet ? ', goal met' : ''}. See your progress`);
  }

  $('progress').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html#timeline') });
    window.close();
  });

  $('review').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html#review') });
    window.close();
  });

  // Changes made by the page (a highlight, Got it) land in storage a moment later.
  let progressTimer = null;
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !Object.keys(changes).some((k) => k.startsWith(HL.PAGE_KEY_PREFIX))) return;
    clearTimeout(progressTimer);
    progressTimer = setTimeout(renderProgress, 150);
  });

  function renderPage() {
    const { highlights } = page;
    const n = highlights.length;
    const toLearn = highlights.filter((h) => h.learn).length;
    $('statHighlights').textContent = String(n);
    $('statNotes').textContent = String(highlights.filter((h) => h.note).length);
    $('statLearnCount').textContent = String(toLearn);
    $('statLearn').classList.toggle('on', toLearn > 0);

    $('empty').hidden = n > 0;
    $('list').hidden = n === 0;
    $('listHead').hidden = n === 0;
    $('copy').disabled = n === 0;
    $('clear').disabled = n === 0;

    const bookmark = highlights.find((h) => h.bookmark);
    $('jump').hidden = !bookmark;
    $('jump').disabled = !!bookmark && !bookmark.found;
    $('jump').title = bookmark && !bookmark.found ? "The bookmarked line isn't on the page right now" : 'Scroll to your bookmark';
    $('jump').dataset.id = bookmark ? bookmark.id : '';
    if (bookmark) {
      $('jumpText').textContent = `“${bookmark.text}”`;
      const when = HL.ago(bookmark.createdAt);
      $('jumpWhen').textContent = !bookmark.found ? 'Not on the page right now' : when ? `Saved ${when}` : '';
    }

    $('list').replaceChildren(...highlights.map(listItem));
  }

  // One highlight on the rail: a dot in its color, the text with its tags, the
  // note, and the Learn more question with Got it.
  function listItem(h) {
    const li = el('li', 'rail-item');
    li.classList.toggle('orphan', !h.found);
    li.style.setProperty('--dot', h.bookmark ? 'var(--accent)' : HL.colorValue(h.color));
    li.title = h.found ? 'Show on page' : '';

    const body = el('div', 'body');
    if (h.image) body.append(picture(h));
    const rich = HL.rich.of(h);
    const text = el('div', rich ? 'text rich' : 'text', rich ? '' : h.text);
    if (rich) text.append(HL.rich.render(rich, { links: false }));
    if (!h.found) text.prepend(el('span', 'note', 'Not found on the page right now'));
    if (h.text || !h.found) body.append(text); // an image may have no description

    const tags = [];
    if (h.bookmark) tags.push(el('span', 'tag bookmark', 'Bookmark'));
    if (h.learnedAt) tags.push(el('span', 'tag learned', 'Learned'));
    if (tags.length) {
      const row = el('span', 'tags');
      row.append(...tags);
      body.append(row);
    }

    if (h.note) body.append(el('span', 'user-note', h.note));
    if (h.tags && h.tags.length) body.append(el('span', 'topics', h.tags.map((t) => `#${t}`).join(' ')));

    if (h.learn) {
      const box = el('div', 'learn-row');
      const question = el('span', 'question');
      question.append(el('span', 'q-mark', '?'), el('span', h.question ? '' : 'muted', h.question || 'Marked to learn more'));
      const got = el('button', 'got');
      got.type = 'button';
      got.title = 'Got it: move to Learned';
      got.append(svg(ICONS.check), el('span', '', 'Got it'));
      got.addEventListener('click', async (e) => {
        e.stopPropagation();
        await send({ type: HL.MSG.SET_LEARN, id: h.id, state: 'learned' }).catch(() => null);
        await refresh();
      });
      box.append(question, got);
      body.append(box);
    }

    const label = `Remove ${h.bookmark ? 'bookmark' : h.image ? HL.imageName(h).toLowerCase() : 'highlight'}`;
    const remove = el('button', 'remove');
    remove.type = 'button';
    remove.title = label;
    remove.setAttribute('aria-label', label);
    remove.append(svg(ICONS.close));
    remove.addEventListener('click', async (e) => {
      e.stopPropagation();
      await send({ type: HL.MSG.DELETE, id: h.id });
      await refresh();
    });

    if (h.found) li.addEventListener('click', () => send({ type: HL.MSG.SCROLL_TO, id: h.id }));
    li.append(body, remove);
    return li;
  }

  // A saved image, small. Its copy is in the extension's own storage.
  function picture(h) {
    const img = el('img', 'picture');
    img.alt = h.text ? '' : HL.imageName(h); // its description is right below
    if (h.image.width && h.image.height) {
      img.width = h.image.width;
      img.height = h.image.height;
    }
    const show = (url) => {
      if (url) img.src = url;
      else img.replaceWith(el('span', 'muted', "This picture's copy is missing"));
    };
    if (pictureUrls.has(h.id)) show(pictureUrls.get(h.id));
    else {
      HL.pictures.get(h.id).then(
        (blob) => {
          if (blob) pictureUrls.set(h.id, URL.createObjectURL(blob));
          show(pictureUrls.get(h.id));
        },
        () => show('')
      );
    }
    return img;
  }

  // Opens or closes reader mode on the page.
  $('reader').addEventListener('click', async () => {
    const res = await send({ type: HL.MSG.READER }).catch(() => null);
    if (res && res.ok) window.close();
    else flashLabel($('reader'), 'No article found on this page', 2500);
  });

  // The choosing happens on the page, so the popup makes way.
  $('screenshot').addEventListener('click', async () => {
    await send({ type: HL.MSG.SAVE_AREA }).catch(() => null);
    window.close();
  });

  // Scrolls the page to its bookmark and closes the popup so the line is in view.
  $('jump').addEventListener('click', async () => {
    const res = await send({ type: HL.MSG.SCROLL_TO, id: $('jump').dataset.id }).catch(() => null);
    if (res && res.ok) window.close();
    else await refresh();
  });

  // The To learn tile opens the To learn list in the library.
  $('statLearn').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html#learn') });
    window.close();
  });

  $('copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(HL.data.toMarkdown([{ ...page, title: page.title || page.url }]));
    flashLabel($('copy'), 'Copied');
  });

  $('sidePanel').addEventListener('click', async () => {
    await chrome.sidePanel.open({ windowId: tab.windowId });
    window.close();
  });

  $('library').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html') });
    window.close();
  });

  // Two clicks to clear, so one stray click can't wipe a page.
  $('clear').addEventListener('click', async () => {
    const label = $('clear').querySelector('span');
    if (!clearArmed) {
      clearArmed = true;
      label.textContent = 'Click again';
      setTimeout(() => {
        clearArmed = false;
        label.textContent = 'Clear page';
      }, 3000);
      return;
    }
    clearArmed = false;
    label.textContent = 'Clear page';
    await send({ type: HL.MSG.CLEAR });
    await refresh();
  });

  function flashLabel(button, text, ms = 1200) {
    const label = button.querySelector('span');
    const original = label.textContent;
    label.textContent = text;
    setTimeout(() => (label.textContent = original), ms);
  }

  // ---- The guide -------------------------------------------------------------

  // A "New" dot on the "?" until the guide has been opened since the last
  // feature update (the guide records the major.minor version it was seen at).
  $('guideDot').hidden = settings.guideSeen === HL.featureVersion();
  if (!$('guideDot').hidden) $('openGuide').title = "How Highlight works · What's new";

  function openGuide() {
    chrome.tabs.create({ url: chrome.runtime.getURL(`guide/guide.html${$('guideDot').hidden ? '' : '#whats-new'}`) });
    window.close();
  }
  $('openGuide').addEventListener('click', openGuide);
  $('guideLink').addEventListener('click', openGuide);
  $('suggestLink').addEventListener('click', () => {
    chrome.tabs.create({ url: HL.suggestUrl() });
    window.close();
  });

  // ---- Settings screen -----------------------------------------------------

  function showSettings(open) {
    $('mainView').hidden = open;
    $('settingsView').hidden = !open;
    (open ? $('closeSettings') : $('openSettings')).focus();
    if (open) renderSpace();
    if (open) renderSync();
    if (!open) closeAddColor();
  }

  $('openSettings').addEventListener('click', () => showSettings(true));
  $('closeSettings').addEventListener('click', () => showSettings(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('settingsView').hidden && $('addColor').hidden) {
      e.preventDefault();
      showSettings(false);
    }
  });

  // ---- Colors --------------------------------------------------------------

  async function saveSettings(patch) {
    settings = HL.cleanSettings(await HL.setSettings(patch));
    renderColors();
  }

  // The palette as radio buttons (the checked one is the default color), with a
  // remove button on custom colors and an add button while there's room.
  function renderColors() {
    const custom = HL.customColors(settings);
    const items = HL.palette(settings).map((color) => {
      const label = HL.colorLabel(color);
      const b = el('button', 'swatch');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(color === settings.defaultColor));
      b.setAttribute('aria-label', label);
      b.title = label;
      b.style.background = HL.colorValue(color);
      b.style.color = HL.textOn(color); // the check mark
      b.addEventListener('click', () => saveSettings({ defaultColor: color }));
      if (!custom.includes(color)) return b;

      const remove = el('button', 'swatch-remove');
      remove.type = 'button';
      remove.title = `Remove ${label}`;
      remove.setAttribute('aria-label', `Remove ${label}`);
      remove.append(svg(ICONS.close));
      remove.addEventListener('click', () => removeColor(color));
      const wrap = el('span', 'swatch-wrap');
      wrap.append(b, remove);
      return wrap;
    });

    if (custom.length < HL.MAX_CUSTOM_COLORS) {
      const add = el('button', 'swatch add');
      add.type = 'button';
      add.id = 'addButton';
      add.title = 'Add your own color';
      add.setAttribute('aria-label', 'Add your own color');
      add.setAttribute('aria-expanded', String(!$('addColor').hidden));
      add.append(svg(ICONS.plus));
      add.addEventListener('click', () => ($('addColor').hidden ? openAddColor() : closeAddColor()));
      items.push(add);
    }
    $('colors').replaceChildren(...items);
  }

  // Highlights already in this color keep it; only the palette loses it.
  function removeColor(color) {
    const patch = { customColors: HL.customColors(settings).filter((c) => c !== color) };
    if (settings.defaultColor === color) patch.defaultColor = HL.DEFAULT_SETTINGS.defaultColor;
    saveSettings(patch);
  }

  function paletteValues() {
    return HL.palette(settings).map(HL.colorValue);
  }

  function openAddColor() {
    const taken = paletteValues();
    const choices = HL.SUGGESTED_COLORS.filter((c) => !taken.includes(c));
    $('suggestions').replaceChildren(
      ...choices.map((color) => {
        const b = el('button');
        b.type = 'button';
        b.dataset.color = color;
        b.title = color.toUpperCase();
        b.setAttribute('aria-label', `Use ${color.toUpperCase()}`);
        b.setAttribute('aria-pressed', 'false');
        b.style.background = color;
        b.addEventListener('click', () => setDraft(color));
        return b;
      })
    );
    $('suggestions').hidden = !choices.length;
    $('addColor').hidden = false;
    setDraft(choices[0] || '#c4b5fd');
    $('addButton')?.setAttribute('aria-expanded', 'true');
    $('colorCode').focus();
    $('colorCode').select();
  }

  function closeAddColor() {
    $('addColor').hidden = true;
    showColorError('');
    $('addButton')?.setAttribute('aria-expanded', 'false');
  }

  // Shows `color` in the picker, the code box and the suggestions.
  function setDraft(color, { typed = false } = {}) {
    const hex = HL.parseHex(color);
    if (hex) $('colorPicker').value = hex;
    if (!typed) $('colorCode').value = (hex || color).toUpperCase();
    for (const b of $('suggestions').children) b.setAttribute('aria-pressed', String(b.dataset.color === hex));
    showColorError('');
  }

  function showColorError(message) {
    $('colorError').textContent = message;
    $('colorError').hidden = !message;
    $('colorCode').setAttribute('aria-invalid', String(!!message));
  }

  $('colorPicker').addEventListener('input', (e) => setDraft(e.target.value));
  $('colorCode').addEventListener('input', (e) => setDraft(e.target.value, { typed: true }));
  $('cancelColor').addEventListener('click', closeAddColor);
  $('addColor').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    closeAddColor();
    $('addButton')?.focus();
  });

  $('addColor').addEventListener('submit', async (e) => {
    e.preventDefault();
    const hex = HL.parseHex($('colorCode').value);
    const custom = HL.customColors(settings);
    if (!hex) return showColorError('Enter a color code like #C4B5FD.');
    if (paletteValues().includes(hex)) return showColorError("That color's already in your palette.");
    if (custom.length >= HL.MAX_CUSTOM_COLORS) return showColorError(`You can add up to ${HL.MAX_CUSTOM_COLORS} colors.`);
    $('addColor').hidden = true;
    await saveSettings({ customColors: [...custom, hex], defaultColor: hex }); // a new color becomes the default
  });

  // ---- Other settings ------------------------------------------------------

  // "While writing too" only matters while the toolbar shows at all.
  function renderToolbarSettings() {
    $('showToolbar').checked = settings.showToolbar;
    $('toolbarInEditors').checked = settings.toolbarInEditors;
    $('toolbarInEditors').disabled = !settings.showToolbar;
  }

  for (const name of ['showToolbar', 'toolbarInEditors']) {
    $(name).addEventListener('change', async (e) => {
      settings = HL.cleanSettings(await HL.setSettings({ [name]: e.target.checked }));
      renderToolbarSettings();
    });
  }

  // The daily goal: Off or a number a day. A goal not in the list (from a backup
  // or an older version) gets its own option.
  function renderGoalSetting() {
    const select = $('dailyGoal');
    const value = String(settings.dailyGoal);
    if (![...select.options].some((o) => o.value === value)) {
      const option = el('option', '', `${value} a day`);
      option.value = value;
      select.append(option);
    }
    select.value = value;
  }

  $('dailyGoal').addEventListener('change', async (e) => {
    settings = HL.cleanSettings(await HL.setSettings({ dailyGoal: Number(e.target.value) }));
    await renderProgress();
  });

  // How much this computer keeps for the extension: the highlights and settings, and the
  // copies of images and screenshots.
  async function renderSpace() {
    try {
      const [saved, text, pictures] = await Promise.all([chrome.storage.local.get(null), chrome.storage.local.getBytesInUse(null), HL.pictures.size()]);
      const highlights = HL.data.toPages(saved).flatMap((p) => p.highlights);
      const n = highlights.length;
      const images = highlights.filter((h) => h.image).length;
      $('spaceUsed').textContent = HL.data.sizeText(text + pictures);
      $('spaceHint').textContent = !n ? 'Nothing saved yet' : `${n} highlight${n === 1 ? '' : 's'}${images ? `, ${images} with a picture` : ''}`;
      $('space').hidden = false;
    } catch {
      $('space').hidden = true;
    }
  }

  // Website sync: one line here, the rest on its own page.
  async function renderSync() {
    const account = await HL.syncState.get().catch(() => null);
    $('syncStatus').textContent = !account
      ? 'Off. Your highlights stay on this computer.'
      : account.status === 'removed'
        ? 'Disconnected on the website. Connect again to sync.'
        : account.status === 'pending'
          ? `Connected to ${account.email}, not started yet`
          : account.error
            ? `${account.error} It will try again.`
            : account.unsent || !account.lastSyncAt
              ? `Syncing to ${account.email}…`
              : `${account.email}, synced ${HL.ago(account.lastSyncAt)}`;
  }

  $('syncLink').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('sync/sync.html') });
    window.close();
  });

  // Brings in what changed on the website, and sends anything that couldn't be sent before.
  // Does nothing unless sync is on.
  chrome.runtime.sendMessage({ type: HL.MSG.SYNC_NOW }).catch(() => {});

  async function renderShortcuts() {
    const commands = await chrome.commands.getAll();
    for (const [id, name] of [['shortcutHighlight', HL.MSG.HIGHLIGHT_SELECTION], ['shortcutNote', HL.MSG.ADD_NOTE], ['shortcutArea', HL.MSG.SAVE_AREA], ['shortcutReader', HL.MSG.READER]]) {
      const command = commands.find((c) => c.name === name);
      if (command && command.shortcut) $(id).textContent = command.shortcut;
    }
  }

  $('shortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
})();
