// The Highlight guide: live counts, the practice area (the real highlighter in demo
// mode, which saves nothing), shortcuts, what's new, and scroll effects.
// Loaded before the content scripts, so demo mode is on before they start.
(() => {
  const HL = globalThis.HL;
  const $ = (id) => document.getElementById(id);
  HL.demo = true; // content/store.js keeps changes in memory only
  HL.demoRoot = () => $('demo'); // content/main.js only highlights in the practice article

  const CHANGES = [
    {
      version: '2.2',
      title: 'A new look for your library',
      items: [
        'Passages now show in their highlight color, the way they look on the page.',
        'In a full tab, the views, filters and topics stay beside your highlights, and cards sit side by side when there is room.',
        'In the side panel, colors, sorting and topics are under the filter button next to the search. Filters you turn on stay in sight, and one click takes them off.'
      ]
    },
    {
      version: '2.1',
      title: 'Reader mode',
      items: [
        'Read an article without ads, menus and pop-ups. Click the Highlight icon, then “Reader mode”. Esc brings the page back.',
        'Highlight, add notes and bookmark your place as usual. It all belongs to the page, in both views.',
        'Pick a text size, a font and light, sepia or dark colors. Highlight remembers them.'
      ]
    },
    {
      version: '2.0',
      title: 'Your library, on every device',
      items: [
        "Connect a free website account in the popup's Settings to open your library on your phone or another computer.",
        'New: edit, delete, import and review your highlights on the website too. The changes show up in Chrome.',
        'New: connect Chrome on another computer to the same account to have one library on both.',
        'Sync is off until you turn it on, and you see what would be uploaded first. Without it, your highlights stay on your computer, as before.'
      ]
    },
    {
      version: '1.20',
      title: 'Read your highlights on the website',
      items: ['The first version of sync: read, search and export your highlights on any device.']
    },
    {
      version: '1.19',
      title: 'Save screenshots',
      items: [
        'Press Alt+Shift+S and drag over any part of a page to keep a picture of it with your highlights. You can also start from the right-click menu or the Highlight popup.',
        'Give it a color, a note, topics or a question. Click it in the library to go back to that place on the page.',
        "See how much space your highlights take on your computer, in the popup's Settings."
      ]
    },
    {
      version: '1.18',
      title: 'Save images',
      items: [
        'Right-click a picture and choose “Save image to Highlight”. It joins your highlights, with a color, a note, topics or a question, and gets an outline on the page.',
        'In the library, view a saved image larger, copy it, or show only images with the filter button. PDF and web page exports and backups include them.'
      ]
    },
    {
      version: '1.17',
      title: 'A shortcut for notes, and a library that shows what you want',
      items: [
        'Select text and press Alt+Shift+M to highlight it and write a note right away. After clicking a highlight, it opens that note.',
        'Choose what the library shows, from its ⋮ menu: hide website icons and names, dates, notes, topics, Learn more or the quick buttons.'
      ]
    },
    {
      version: '1.16',
      title: 'Highlights keep their formatting',
      items: [
        'Bold, italics, links, lists, headings, quotes and code now look the way they did on the page, in the library, the popup and your exports.',
        'Copying a highlight keeps the formatting too, and long highlights in the library have a Show more button. Highlights you made before this update stay plain.'
      ]
    },
    {
      version: '1.15',
      title: 'PDF, web page and new filters',
      items: [
        'Export your highlights as a PDF or a web page, from the ⋮ menu in the library. Search or filter first to export only those.',
        'Filter by website and by date, with the new button beside the search.'
      ]
    },
    {
      version: '1.14',
      title: 'Flashcards',
      items: [
        'Passages you learned come back as flashcards, if they have a question. Find them under Review in the To learn tab.',
        'Say how well you remembered each one. The better you know it, the longer it stays away: 3 days, 8 days, 3 weeks and on.'
      ]
    },
    {
      version: '1.13',
      title: "Highlight in what you're writing",
      items: [
        "Highlighting now works in text you can edit, like email drafts, documents and chat prompts. What you're writing isn't changed.",
        "There, the toolbar opens below your selection, out of the way of the editor's own menu. You can turn it off just for writing in the popup's Settings."
      ]
    },
    {
      version: '1.12',
      title: 'Highlight in ChatGPT drafts',
      items: [
        "Highlighting now works in ChatGPT's writing blocks, the drafts you can edit in place. Your draft itself isn't changed.",
        'There, a dotted underline means a note and a wavy one means Learn more.'
      ]
    },
    {
      version: '1.11',
      title: 'An on/off switch',
      items: [
        'Turn highlighting off in the toolbar popup when you just want to read. The icon shows OFF until you turn it back on.',
        'Your saved highlights stay on the page, and the library keeps working.'
      ]
    },
    {
      version: '1.10',
      title: 'Topics and progress',
      items: [
        'Tag highlights with topics, then filter, search (#topic) and export by topic.',
        'A daily goal, your streak and the last 7 days, on the Timeline and in the popup.'
      ]
    },
    { version: '1.9', title: 'A guide to Highlight', items: ['This page, with a practice area to try everything.', 'Open it from the "?" in the toolbar popup, or the library menu.'] },
    { version: '1.8', title: 'Learn more, tracked', items: ['Learn more has its own question, separate from notes.', 'Got it moves a passage to your Learned list, with what you learned.', 'A new popup and a modern note box.'] },
    { version: '1.7', title: 'Your colors everywhere', items: ['Add your own colors from the library too.', 'A clearer "This page" view in the side panel.'] },
    { version: '1.6', title: 'A fresh look', items: ['A new icon.', 'Modern All pages, Timeline and To learn views.'] }
  ];

  const COMMANDS = {
    _execute_action: 'Open the Highlight popup',
    'highlight-selection': 'Highlight the selected text',
    'add-note': 'Highlight the selected text and add a note',
    'save-area': 'Save a screenshot',
    'reader-mode': 'Open or close reader mode',
    'open-side-panel': 'Open the library in the side panel'
  };

  const openLibrary = () => chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html') });
  $('openLibrary').addEventListener('click', openLibrary);
  $('openLibraryHero').addEventListener('click', openLibrary);
  $('changeShortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));
  $('resetDemo').addEventListener('click', () => {
    HL.toolbar && HL.toolbar.hide();
    HL.marker && HL.marker.unwrapAll();
    HL.store && HL.store.clear();
  });

  const version = chrome.runtime.getManifest().version;
  $('version').textContent = version;
  if (location.hash === '#welcome') $('welcome').hidden = false;
  // Seen: the popup's "New" dot goes away until the next feature update.
  HL.setSettings({ guideSeen: version.split('.').slice(0, 2).join('.') }).catch(() => {});

  // ---- Your reading -----------------------------------------------------------
  async function renderStats() {
    const pages = HL.data.toPages(await chrome.storage.local.get(null));
    const all = pages.flatMap((p) => p.highlights);
    $('stats').hidden = !all.length;
    $('start').hidden = !!all.length;
    $('statHighlights').textContent = all.length;
    $('statPages').textContent = pages.length;
    $('statNotes').textContent = all.filter((h) => HL.noteOf(h)).length;
    $('statLearn').textContent = all.filter((h) => HL.learnStateOf(h) === 'learn').length;
    $('statLearned').textContent = all.filter((h) => HL.learnStateOf(h) === 'learned').length;
    $('statStreak').textContent = HL.data.progress(pages).streak.current;
  }
  renderStats();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(changes).some((k) => k.startsWith(HL.PAGE_KEY_PREFIX))) renderStats();
  });

  // ---- Shortcuts ----------------------------------------------------------------
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const keys = (combo) => {
    const box = el('span', 'keys');
    if (!combo) box.append(el('span', 'not-set', 'Not set'));
    else combo.split('+').forEach((k) => box.append(el('kbd', '', k.trim())));
    return box;
  };
  const row = (label, combo) => {
    const li = el('li');
    li.append(el('span', '', label), keys(combo));
    return li;
  };
  (async () => {
    const commands = await chrome.commands.getAll();
    const rows = commands.filter((c) => COMMANDS[c.name]).map((c) => row(COMMANDS[c.name], c.shortcut));
    const mac = /Mac|iP(hone|ad)/.test(navigator.platform);
    rows.push(
      row('Save a note or question', mac ? '⌘+Return' : 'Ctrl+Enter'),
      row('Save topics', mac ? 'Return' : 'Enter'),
      row('Close the note box or a menu', 'Esc')
    );
    $('shortcutList').replaceChildren(...rows);
  })();

  // ---- What's new ---------------------------------------------------------------
  $('changes').replaceChildren(
    ...CHANGES.map((c) => {
      const li = el('li');
      const list = el('ul');
      list.append(...c.items.map((t) => el('li', '', t)));
      li.append(el('span', 'version', c.version), el('h3', '', c.title), list);
      return li;
    })
  );

  // ---- Scroll effects: fade sections in, mark the current section in the nav --------
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('shown');
          reveal.unobserve(e.target);
        }
      }
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll('.reveal').forEach((n) => reveal.observe(n));

  const links = [...document.querySelectorAll('.nav a')];
  const spy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${e.target.id}`));
      }
    },
    { rootMargin: '-45% 0px -50% 0px' }
  );
  links.forEach((a) => {
    const target = document.querySelector(a.getAttribute('href'));
    if (target) spy.observe(target);
  });
})();
