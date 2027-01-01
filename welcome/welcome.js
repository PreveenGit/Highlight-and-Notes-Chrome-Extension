// The welcome page: four steps, each a line on the left that gets marked when it's done.
//   1. make a highlight in the practice article (the real highlighter in demo mode)
//   2. pin the button to Chrome's toolbar
//   3. keep highlights on this computer, or connect an account
//   4. shortcuts, and off you go
// Loaded before the content scripts, so demo mode is on before they start.
(() => {
  const HL = globalThis.HL;
  const $ = (id) => document.getElementById(id);
  HL.demo = true; // content/store.js keeps changes in memory only
  HL.demoRoot = () => $('practice'); // content/main.js only highlights in the practice article

  const [TRY, PIN, HOME, READY] = [0, 1, 2, 3];
  const CHECK_MS = 1000;
  const steps = [...document.querySelectorAll('.step')];
  const lines = [...document.querySelectorAll('#passage li')];
  const done = new Set();
  let step = TRY;
  let color = 'yellow'; // of the first practice highlight, and so of the first line

  const openTab = (path) => chrome.tabs.create({ url: new URL(path, chrome.runtime.getURL('/')).href });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Steps -------------------------------------------------------------------

  function paint() {
    const others = HL.COLOR_NAMES.filter((name) => name !== color);
    lines.forEach((li, i) => {
      const own = i === TRY ? color : others[i - 1];
      li.classList.toggle('done', done.has(i));
      li.style.setProperty('--hl', HL.colorValue(own));
      li.style.setProperty('--on', HL.textOn(own));
      if (i === step) li.firstElementChild.setAttribute('aria-current', 'step');
      else li.firstElementChild.removeAttribute('aria-current');
    });
  }

  function go(to) {
    putAway();
    step = to;
    if (step === READY) done.add(READY);
    steps.forEach((section, i) => (section.hidden = i !== step));
    $('skip').classList.toggle('gone', step === READY);
    paint();
    check();
    scrollTo(0, 0);
    steps[step].querySelector('h2').focus({ preventScroll: true });
  }

  function finish(i) {
    done.add(i);
    go(i + 1);
  }

  lines.forEach((li, i) => li.firstElementChild.addEventListener('click', () => go(i)));
  $('skip').addEventListener('click', () => go(READY));

  // Pinning and signing in happen outside this page.
  function check() {
    if (step === PIN) renderPin();
    if (step === HOME) renderHome();
  }
  setInterval(() => document.hidden || check(), CHECK_MS);
  document.addEventListener('visibilitychange', () => document.hidden || check());

  // ---- 1. The first highlight ----------------------------------------------------

  // The highlighter says nothing to this page, but every change shows on its marks.
  new MutationObserver(() => {
    const made = HL.store.all();
    if (!made.length) return;
    if (!done.has(TRY)) {
      done.add(TRY);
      stopShowing();
      $('showMe').hidden = true;
      $('tried').hidden = false;
    }
    const first = made[0];
    color = first.bookmark ? 'blue' : first.color;
    const noted = made.some((h) => HL.noteOf(h));
    $('tryTitle').textContent = "That's a highlight";
    $('tryText').textContent = noted
      ? 'Your note stays with it, on the page and in your library.'
      : 'On a real page, it will be there when you come back. Click it to add a note.';
    paint();
  }).observe($('practice'), { childList: true, subtree: true, attributes: true });

  $('tried').addEventListener('click', () => finish(TRY));

  // "Show me how" selects a sentence bit by bit, the way dragging the mouse does, and lets go.
  let showing = 0;
  function stopShowing() {
    cancelAnimationFrame(showing);
    showing = 0;
  }
  // The selection goes too: the highlighter looks at it after every click.
  function putAway() {
    stopShowing();
    getSelection().removeAllRanges();
    HL.toolbar.hide();
  }
  $('showMe').addEventListener('click', () => {
    putAway();
    const text = $('sentence').firstChild;
    $('sentence').scrollIntoView({ block: 'nearest' });
    $('tryTitle').textContent = 'Now pick a color';
    // A moment later: the mouse button that was just let go would bring up the toolbar for
    // the first few letters.
    const start = performance.now() + 200;
    const drag = (now) => {
      if (now < start) {
        showing = requestAnimationFrame(drag);
        return;
      }
      const part = calm ? 1 : Math.min(1, (now - start) / 1100);
      getSelection().setBaseAndExtent(text, 0, text, Math.max(1, Math.round(text.length * part)));
      if (part < 1) {
        showing = requestAnimationFrame(drag);
        return;
      }
      showing = 0;
      const { right, bottom } = $('sentence').getBoundingClientRect();
      $('sentence').dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: right, clientY: bottom }));
    };
    showing = requestAnimationFrame(drag);
  });

  // ---- 2. The toolbar button -------------------------------------------------------

  async function renderPin() {
    const { isOnToolbar } = await chrome.action.getUserSettings();
    $('chromePicture').classList.toggle('pinned', isOnToolbar);
    $('pinState').classList.toggle('ok', isOnToolbar);
    // Only when it changes, so a screen reader isn't told every second.
    const text = isOnToolbar ? 'Pinned. Your highlights are one click away.' : 'Not pinned yet. This changes by itself once you pin it.';
    if ($('pinState').textContent !== text) $('pinState').textContent = text;
    $('pinned').textContent = isOnToolbar ? 'Continue' : 'Continue without pinning';
    $('pinned').classList.toggle('plain', !isOnToolbar);
    if (isOnToolbar !== done.has(PIN)) {
      if (isOnToolbar) done.add(PIN);
      else done.delete(PIN);
      paint();
    }
  }
  $('pinned').addEventListener('click', () => finish(PIN));

  // ---- 3. This computer or an account ------------------------------------------------

  let signingIn = false; // the website's Connect page was opened from here

  const signIn = () => {
    signingIn = true;
    openTab(`${HL.SITE}/connect`);
    renderHome();
  };

  async function renderHome() {
    const account = await HL.syncState.get().catch(() => null);
    const status = account && account.status !== 'removed' ? account.status : null; // 'pending', 'on'
    if (status) $('everywhere').checked = true;
    $('here').disabled = !!status; // turning it off is on the sync page
    const site = new URL(HL.SITE).host;
    const view = $('here').checked
      ? { text: 'Removing the extension deletes them too, so export a backup from the library now and then.', button: 'Keep them here' }
      : status === 'on'
        ? { text: `Connected. Your highlights sync to ${account.email}.`, button: 'Continue' }
        : status === 'pending'
          ? { text: `Connected to ${account.email}. Click Start sync in the tab that opened, and you're set.`, button: 'Continue', again: 'Open the sync page' }
          : signingIn
            ? { text: 'Finish signing in in the other tab. This page follows along.', button: 'Continue', again: 'Open the sign-in again' }
            : {
                text: `You'll sign in at ${site}, and nothing is sent until you start sync. Synced highlights are stored on the website's servers and aren't end-to-end encrypted.`,
                button: 'Connect an account'
              };
    if ($('homeText').textContent !== view.text) $('homeText').textContent = view.text;
    $('chosen').textContent = view.button;
    $('chosen').onclick = $('everywhere').checked && !status && !signingIn ? signIn : () => finish(HOME);
    $('again').hidden = !view.again;
    $('again').textContent = view.again || '';
    $('again').onclick = status === 'pending' ? () => openTab('sync/sync.html') : signIn;
  }
  $('here').addEventListener('change', renderHome);
  $('everywhere').addEventListener('change', renderHome);

  // ---- 4. Shortcuts ------------------------------------------------------------------

  const KEYS = {
    'highlight-selection': 'Highlight the selected text',
    'add-note': 'Highlight it and write a note',
    'save-area': 'Save a screenshot',
    'open-side-panel': 'Open your library'
  };
  (async () => {
    // As Chrome has them: a key another extension took isn't set, and those are left out.
    const commands = (await chrome.commands.getAll()).filter((c) => KEYS[c.name] && c.shortcut);
    $('keys').replaceChildren(
      ...Object.keys(KEYS).flatMap((name) => {
        const command = commands.find((c) => c.name === name);
        if (!command) return [];
        const li = document.createElement('li');
        const keys = document.createElement('span');
        keys.append(
          ...command.shortcut.split('+').map((key) => {
            const kbd = document.createElement('kbd');
            kbd.textContent = key.trim();
            return kbd;
          })
        );
        li.append(KEYS[name], keys);
        return [li];
      })
    );
  })();
  $('library').addEventListener('click', () => openTab('library/library.html'));

  paint();
})();
