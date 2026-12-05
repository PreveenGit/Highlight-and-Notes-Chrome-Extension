// The promo video: a timeline that drives the real extension in a mock browser
// window. store/video/record.mjs calls __promo.init(), then for every frame
// __promo.step(t) (t in seconds of video), sends the input events it returns (real
// mouse and keyboard input, through the DevTools protocol), calls __promo.settle()
// and takes a screenshot. Nothing depends on the wall clock, so every run gives the
// same video however long the screenshots take.
(() => {
  const $ = (id) => document.getElementById(id);
  const P = (window.__promo = {});

  // Lines of the article that the video selects (each sits on one source line).
  const PHRASE_1 = 'Reading is not a race; it is a conversation with someone who is not in the room.';
  const PHRASE_2 = 'mark the sentence that changed your mind';
  const PHRASE_BOOKMARK = 'And when you have to stop halfway through, leave yourself a sign.';
  const NOTE = 'Opening line for my talk on attention';
  const QUESTION = 'Why does marking a sentence help me remember it?';

  // ---- Timeline engine ---------------------------------------------------

  let now = 0; // time of the frame being drawn
  let scriptTime = 0; // how far the script has got
  let waiters = []; // { at, resolve }
  let tweens = [];
  let outbox = []; // input events for the recorder
  let blocker = null; // { test, resolve, label }: the frame waits (in real time) for this
  let finished = false;
  let failure = null;

  const ease = {
    linear: (p) => p,
    inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    out: (p) => 1 - Math.pow(1 - p, 3),
    in: (p) => p * p * p,
    back: (p) => 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2)
  };
  const lerp = (a, b, p) => a + (b - a) * p;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

  // Moves the script `sec` seconds along the timeline.
  function wait(sec) {
    scriptTime += sec;
    const at = scriptTime;
    return new Promise((resolve) => waiters.push({ at, resolve }));
  }

  // Runs fn `sec` seconds from the script's current time, without waiting for it
  // (anything fn starts is timed from then).
  function later(sec, fn) {
    const at = scriptTime + sec;
    waiters.push({
      at,
      resolve: () => {
        const saved = scriptTime;
        scriptTime = at;
        try {
          fn();
        } finally {
          scriptTime = saved;
        }
      }
    });
  }

  // Calls fn(eased, raw) on every frame from `start` for `dur` seconds.
  function tween(dur, fn, { start = scriptTime, easing = ease.inOut } = {}) {
    const t = { start, dur, fn, easing, done: false };
    tweens.push(t);
    return t;
  }

  // Holds the video (not the clock) until test() is true, e.g. while a frame loads.
  function until(test, label) {
    return new Promise((resolve) => (blocker = { test, resolve, label }));
  }

  function passes(test) {
    try {
      return !!test();
    } catch {
      return false;
    }
  }

  async function flush() {
    for (let guard = 0; guard < 500; guard++) {
      await sleep(0); // let the script run up to its next wait
      if (blocker) {
        const since = performance.now();
        while (!passes(blocker.test)) {
          if (performance.now() - since > 20000) throw new Error(`Timed out: ${blocker.label}`);
          await sleep(25);
        }
        const { resolve } = blocker;
        blocker = null;
        resolve();
        continue;
      }
      const due = waiters.filter((w) => w.at <= now + 1e-6).sort((a, b) => a.at - b.at);
      if (!due.length) return;
      waiters = waiters.filter((w) => !due.includes(w));
      due.forEach((w) => w.resolve());
    }
  }

  function render() {
    for (const t of tweens) {
      if (t.done || now < t.start) continue;
      const raw = t.dur > 0 ? clamp((now - t.start) / t.dur, 0, 1) : 1;
      t.fn(t.easing(raw), raw);
      if (raw >= 1) t.done = true;
    }
    tweens = tweens.filter((t) => !t.done);
    drawCursor();
    drawCamera();
    sizePopup();
  }

  function frames() {
    return ['article', 'popupFrame', 'panelFrame'].map((id) => $(id).contentWindow).filter((w) => w && w.__promoClock);
  }

  function tickFrames() {
    for (const w of frames()) w.__promoClock.tick(now * 1000);
  }

  P.step = async (t) => {
    now = t;
    if (!failure) {
      try {
        await flush();
      } catch (err) {
        failure = String(err && err.stack ? err.stack : err);
      }
    }
    render();
    tickFrames();
    const events = outbox;
    outbox = [];
    return { events, done: finished || !!failure, error: failure };
  };

  // After the recorder sent this frame's input: let the page react, and start any
  // animation that input began at this frame's time.
  P.settle = async () => {
    tickFrames();
    await raf();
    tickFrames();
    await sleep(30);
    tickFrames();
    await raf();
    sizePopup();
    await raf();
  };

  // ---- Frames and points ---------------------------------------------------

  const art = () => $('article').contentWindow;
  const pop = () => $('popupFrame').contentWindow;
  const pan = () => $('panelFrame').contentWindow;

  // A point inside a frame, in stage coordinates (through the camera's transform).
  function fromFrame(frameEl, x, y) {
    const r = frameEl.getBoundingClientRect();
    const s = r.width / frameEl.offsetWidth;
    return { x: r.left + x * s, y: r.top + y * s };
  }

  function centerOf(frameEl, el, dx = 0.5, dy = 0.5) {
    const r = el.getBoundingClientRect();
    return fromFrame(frameEl, r.left + r.width * dx, r.top + r.height * dy);
  }

  function phraseRects(phrase) {
    const w = art();
    const index = w.HL.anchor.buildIndex();
    const start = index.text.indexOf(phrase);
    if (start < 0) throw new Error(`Phrase not found: ${phrase}`);
    const range = w.HL.anchor.toRange(index, start, start + phrase.length);
    return [...range.getClientRects()].filter((r) => r.width > 2 && r.height > 2);
  }

  const phraseStart = (phrase) => () => {
    const r = phraseRects(phrase)[0];
    return fromFrame($('article'), r.left + 2, r.top + r.height / 2);
  };
  const phraseEnd = (phrase) => () => {
    const rects = phraseRects(phrase);
    const r = rects[rects.length - 1];
    return fromFrame($('article'), r.right - 1, r.top + r.height / 2);
  };

  // A button in the page's toolbar (it lives in a closed shadow root).
  function toolbarEl(selector) {
    for (const root of art().__promoClock.shadows) {
      const el = root.querySelector(selector);
      if (el) return el;
    }
    return null;
  }
  const tool = (selector) => () => centerOf($('article'), toolbarEl(selector));
  const swatch = (color) => tool(`button[data-color="${color}"]`);
  const action = (name) => tool(`button[data-action="${name}"]`);

  const markEl = (color) => art().document.querySelector(`mark.hl-mark[data-hl-color="${color}"]`);
  const mark = (color) => () => {
    const r = markEl(color).getClientRects()[0];
    return fromFrame($('article'), r.left + Math.min(60, r.width / 2), r.top + r.height / 2);
  };

  const inPopup = (selector) => () => centerOf($('popupFrame'), pop().document.querySelector(selector));
  const inPanel = (selector, dx, dy) => () => centerOf($('panelFrame'), pan().document.querySelector(selector), dx, dy);

  // The "Got it" button on the To learn card with this question: the one whose
  // nearest ancestor with the question holds no other Got it button.
  const gotItFor = (question) => () => {
    const doc = pan().document;
    const buttons = [...doc.querySelectorAll('button')].filter((b) => /Got it/.test(b.textContent));
    const button = buttons.find((b) => {
      let el = b.parentElement;
      while (el && !el.textContent.includes(question)) el = el.parentElement;
      return el && buttons.filter((other) => el.contains(other)).length === 1;
    });
    return centerOf($('panelFrame'), button);
  };

  // An element of the stage itself (the mock browser's icons).
  function onStage(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // ---- Mouse and keyboard -----------------------------------------------------

  const mouse = { x: 1180, y: 700, down: false, visible: 0, text: false };

  function setMouse(x, y) {
    if (Math.abs(x - mouse.x) < 0.01 && Math.abs(y - mouse.y) < 0.01) return;
    mouse.x = x;
    mouse.y = y;
    outbox.push({ type: 'mouseMoved', x, y, button: mouse.down ? 'left' : 'none', buttons: mouse.down ? 1 : 0 });
  }

  const pointOf = (target) => (typeof target === 'function' ? target() : target);

  // Moves the pointer along a gentle arc (straight while dragging), without waiting.
  function glide(target, dur = 0.6, { arc = !mouse.down, easing = ease.inOut } = {}) {
    let from = null;
    return tween(
      dur,
      (e) => {
        if (!from) from = { x: mouse.x, y: mouse.y };
        const to = pointOf(target);
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const bend = arc ? Math.sin(Math.PI * e) * Math.hypot(dx, dy) * 0.08 : 0;
        const len = Math.hypot(dx, dy) || 1;
        setMouse(lerp(from.x, to.x, e) - (dy / len) * bend, lerp(from.y, to.y, e) + (dx / len) * bend);
      },
      { easing }
    );
  }

  async function moveTo(target, dur = 0.6, options) {
    const t = glide(target, dur, options);
    await wait(dur);
    t.done = true;
    const to = pointOf(target);
    setMouse(to.x, to.y);
  }

  function press() {
    mouse.down = true;
    outbox.push({ type: 'mousePressed', x: mouse.x, y: mouse.y, button: 'left', buttons: 1, clickCount: 1 });
    ripple();
  }

  function release() {
    mouse.down = false;
    outbox.push({ type: 'mouseReleased', x: mouse.x, y: mouse.y, button: 'left', buttons: 0, clickCount: 1 });
  }

  async function click(target, dur = 0.6) {
    if (target) await moveTo(target, dur);
    await wait(0.1);
    press();
    await wait(0.08);
    release();
    await wait(0.12);
  }

  // Selects text by dragging across it, as a reader would.
  async function drag(from, to, dur) {
    await moveTo(from, 0.7);
    mouse.text = true;
    await wait(0.12);
    press();
    await moveTo(to, dur, { easing: ease.inOut });
    await wait(0.08);
    release();
    await wait(0.05);
    mouse.text = false;
  }

  async function type(text, perSecond = 16) {
    const dur = text.length / perSecond;
    let typed = 0;
    const flushTo = (n) => {
      if (n <= typed) return;
      outbox.push({ type: 'insertText', text: text.slice(typed, n) });
      typed = n;
    };
    const t = tween(dur, (_, raw) => flushTo(Math.floor(raw * text.length)), { easing: ease.linear });
    await wait(dur);
    t.done = true;
    flushTo(text.length);
  }

  function drawCursor() {
    const c = $('cursor');
    c.style.transform = `translate(${mouse.x}px, ${mouse.y}px)`;
    c.style.opacity = mouse.visible;
    c.classList.toggle('text', mouse.text);
  }

  function showCursor(visible, dur = 0.3) {
    const from = mouse.visible;
    tween(dur, (e) => (mouse.visible = lerp(from, visible ? 1 : 0, e)));
  }

  function ripple() {
    const r = $('ripple');
    const { x, y } = mouse;
    tween(
      0.45,
      (e, raw) => {
        r.style.transform = `translate(${x}px, ${y}px) scale(${lerp(0.35, 1.25, e)})`;
        r.style.opacity = raw >= 1 ? 0 : 0.9 * (1 - raw);
      },
      { easing: ease.out }
    );
  }

  // ---- Camera ------------------------------------------------------------------

  // The window is 1280x640 at (80, 15) in the 1440x670 region; the camera keeps the
  // window point (cx, cy) at the region's center, scaled by s.
  const WIN = { left: 80, top: 15, width: 1280, height: 640 };
  const REGION = { width: 1440, height: 670 };
  const HOME = { s: 1, cx: WIN.width / 2, cy: WIN.height / 2 };
  // The side panel, from the library's header to the bottom, and part of the page.
  const PANEL_VIEW = { s: 1.2, cx: WIN.width, cy: 361 };
  const cam = { ...HOME };

  function clampCam({ s, cx, cy }) {
    const halfW = REGION.width / s / 2;
    const halfH = REGION.height / s / 2;
    return {
      s,
      cx: halfW * 2 >= WIN.width ? WIN.width / 2 : clamp(cx, halfW, WIN.width - halfW),
      cy: halfH * 2 >= WIN.height ? WIN.height / 2 : clamp(cy, halfH, WIN.height - halfH)
    };
  }

  function drawCamera() {
    const x = REGION.width / 2 - WIN.left - cam.cx * cam.s;
    const y = REGION.height / 2 - WIN.top - cam.cy * cam.s;
    $('window').style.transform = `translate(${x}px, ${y}px) scale(${cam.s})`;
  }

  // A stage point as a point of the (untransformed) window.
  function windowPoint({ x, y }) {
    const r = $('window').getBoundingClientRect();
    return { x: (x - r.left) / cam.s, y: (y - r.top) / cam.s };
  }

  function camera(target, dur = 0.9) {
    const from = { ...cam };
    const to = clampCam(typeof target === 'function' ? target() : target);
    tween(dur, (e) => {
      cam.s = lerp(from.s, to.s, e);
      cam.cx = lerp(from.cx, to.cx, e);
      cam.cy = lerp(from.cy, to.cy, e);
    });
  }

  // Zoom in on a stage point (or a function returning one).
  const zoomAt = (point, s) => () => {
    const p = windowPoint(pointOf(point));
    return { s, cx: p.x, cy: p.y };
  };

  // ---- Captions, keys, intro and outro -------------------------------------------

  let captionShown = false;
  function caption(kicker, title, sub) {
    const el = $('caption');
    const set = () => {
      el.querySelector('.kicker').textContent = kicker;
      el.querySelector('.title').textContent = title;
      el.querySelector('.sub').textContent = sub;
    };
    const hasOld = captionShown;
    captionShown = true;
    let swapped = false;
    tween(
      hasOld ? 0.75 : 0.5,
      (_, raw) => {
        const split = hasOld ? 0.35 : 0;
        if (raw < split) {
          const e = ease.in(raw / split);
          el.style.opacity = 1 - e;
          el.style.transform = `translateY(${-10 * e}px)`;
        } else {
          if (!swapped) {
            set();
            swapped = true;
          }
          const e = ease.out((raw - split) / (1 - split));
          el.style.opacity = e;
          el.style.transform = `translateY(${14 * (1 - e)}px)`;
        }
      },
      { easing: ease.linear }
    );
  }

  function hideCaption(dur = 0.4) {
    const el = $('caption');
    tween(dur, (e) => {
      el.style.opacity = 1 - e;
      el.style.transform = `translateY(${-10 * e}px)`;
    });
  }

  function showKeys(hold = 1.4) {
    const el = $('keys');
    tween(
      0.35,
      (e) => {
        el.style.opacity = Math.min(1, e * 1.5);
        el.style.transform = `translateX(-50%) translateY(${16 * (1 - e)}px) scale(${lerp(0.92, 1, e)})`;
      },
      { easing: ease.back }
    );
    const keys = [...el.querySelectorAll('kbd')];
    keys.forEach((k, i) =>
      tween(
        0.16,
        (_, raw) => {
          const down = Math.sin(Math.PI * raw);
          k.style.transform = `translateY(${2 * down}px)`;
          k.style.boxShadow = `inset 0 ${-3 + 2 * down}px 0 #d7d9e6`;
        },
        { start: scriptTime + 0.35 + i * 0.12 }
      )
    );
    tween(
      0.3,
      (e) => {
        el.style.opacity = 1 - e;
        el.style.transform = `translateX(-50%) translateY(${8 * e}px)`;
      },
      { start: scriptTime + hold }
    );
  }

  // Fades the hero's parts in one after another.
  function heroIn(id, at = 0) {
    const hero = $(id);
    hero.style.opacity = 1;
    const parts = [...hero.children];
    parts.forEach((el, i) => {
      el.style.opacity = 0;
      tween(
        0.6,
        (e) => {
          el.style.opacity = e;
          const scale = el.classList.contains('hero-icon') ? lerp(0.7, 1, e) : 1;
          el.style.transform = `translateY(${18 * (1 - e)}px) scale(${scale})`;
        },
        { start: scriptTime + at + i * 0.18, easing: i === 0 ? ease.back : ease.out }
      );
    });
    const fill = hero.querySelector('.brush-fill');
    tween(0.55, (e) => (fill.style.transform = `scaleX(${e})`), { start: scriptTime + at + 0.75, easing: ease.inOut });
  }

  // ---- The popup and the side panel ------------------------------------------------

  async function openPopup() {
    const box = $('popup');
    const icon = $('extIcon');
    const iconRight = icon.offsetLeft + icon.offsetWidth;
    box.style.left = `${Math.min(WIN.width - 368, iconRight - 344)}px`;
    $('popupFrame').src = `ui.html?ui=popup&t=${Date.now()}`;
    await until(() => {
      const doc = pop().document;
      return pop().__uiLoaded && !doc.getElementById('page').hidden && doc.querySelector('#list > *');
    }, 'the popup');
    box.style.visibility = 'visible';
    tween(
      0.22,
      (e) => {
        box.style.opacity = e;
        box.style.transform = `translateY(${-6 * (1 - e)}px) scale(${lerp(0.97, 1, e)})`;
      },
      { easing: ease.out }
    );
  }

  P.closePopup = () => {
    const box = $('popup');
    tween(
      0.16,
      (e, raw) => {
        box.style.opacity = 1 - e;
        if (raw >= 1) box.style.visibility = 'hidden';
      },
      { start: now, easing: ease.in }
    );
  };

  function sizePopup() {
    const w = pop();
    if (!w || !w.__uiLoaded) return;
    $('popupFrame').style.height = `${w.document.body.scrollHeight}px`;
  }

  async function openPanel() {
    $('panelFrame').src = `ui.html?ui=panel&t=${Date.now()}`;
    await until(() => {
      const doc = pan().document;
      return pan().__uiLoaded && doc.querySelector('#summary') && doc.querySelector('#summary').textContent.trim() && doc.querySelector('.item');
    }, 'the side panel');
    tween(0.5, (e) => ($('panel').style.width = `${381 * e}px`), { easing: ease.out });
  }

  P.openPanel = () => {};

  // ---- Talking to the article ------------------------------------------------------

  P.sendToTab = (msg) => art().__hlSend(msg);

  function scrollArticle(y, dur, start = scriptTime) {
    const w = art();
    let from = null;
    tween(
      dur,
      (e) => {
        if (from === null) from = w.scrollY;
        w.scrollTo(0, lerp(from, y, e));
      },
      { start }
    );
  }

  // Smooth scrolls in the article (the bookmark jump) run on the video's clock.
  P.scrollIntoView = (win, el, options = {}) => {
    if (win !== art()) {
      el.scrollIntoView({ block: options.block || 'center' });
      return;
    }
    const r = el.getBoundingClientRect();
    const max = win.document.documentElement.scrollHeight - win.innerHeight;
    const y = clamp(win.scrollY + r.top - (win.innerHeight - r.height) / 2, 0, max);
    scrollArticle(y, 1.0, now);
  };

  // ---- Setup ---------------------------------------------------------------------------

  async function seed() {
    for (const key of Object.keys(localStorage)) if (key.startsWith('chrome-stub:')) localStorage.removeItem(key);
    const pages = await (await fetch('../screenshots/sample-library.json', { cache: 'reload' })).json();
    const base = Date.now();
    for (const page of pages) {
      const highlights = page.highlights.map((h, i) => ({
        id: h.id,
        color: h.color,
        text: h.text,
        quote: { exact: h.text, prefix: '', suffix: '' },
        position: { start: i * 1000, end: i * 1000 + h.text.length },
        createdAt: base - h.daysAgo * 86400000,
        ...(h.note ? { note: h.note } : {}),
        ...(h.bookmark ? { bookmark: true } : {}),
        ...(h.learn ? { learn: true } : {}),
        ...(h.question ? { question: h.question } : {}),
        ...(h.answer ? { answer: h.answer } : {}),
        ...(Array.isArray(h.tags) ? { tags: h.tags } : {}),
        ...(h.learnedDaysAgo !== undefined ? { learnedAt: base - h.learnedDaysAgo * 86400000 } : {})
      }));
      localStorage.setItem(`chrome-stub:hl:${page.url}`, JSON.stringify({ url: page.url, title: page.title, highlights }));
    }
  }

  P.init = async () => {
    await seed();
    $('article').src = 'article.html?stub';
    const since = performance.now();
    while (!passes(() => art().HL.started && art().HL.store.key())) {
      if (performance.now() - since > 20000) throw new Error('The article did not load.');
      await sleep(30);
    }
    await document.fonts.ready;
    script().then(
      () => (finished = true),
      (err) => (failure = String(err && err.stack ? err.stack : err))
    );
    return { width: 1440, height: 810 };
  };

  // ---- The storyboard -------------------------------------------------------------------

  async function script() {
    // Intro: the name and the promise.
    heroIn('intro');
    await wait(3.1);
    tween(
      0.45,
      (e) => {
        $('intro').style.opacity = 1 - e;
        $('intro').style.transform = `translateY(${-40 * e}px) scale(${lerp(1, 0.96, e)})`;
      },
      { easing: ease.in }
    );
    tween(
      1.0,
      (e) => {
        $('region').style.opacity = Math.min(1, e * 1.4);
        $('region').style.transform = `translateY(${70 * (1 - e)}px)`;
      },
      { start: scriptTime + 0.4, easing: ease.out }
    );
    later(0.75, () => caption('Highlight', 'Mark what matters, in any color', 'Select text and pick a color. It is still there when you come back.'));
    await wait(1.3);

    // Highlight two passages.
    mouse.x = 1080;
    mouse.y = 620;
    showCursor(true);
    await drag(phraseStart(PHRASE_1), phraseEnd(PHRASE_1), 1.0);
    await wait(0.45);
    await click(swatch('yellow'), 0.55);
    await wait(0.55);
    await drag(phraseStart(PHRASE_2), phraseEnd(PHRASE_2), 0.7);
    await wait(0.4);
    await click(swatch('green'), 0.55);
    await wait(0.7);

    // A note on the first one.
    caption('Notes', 'Write notes in the margin', 'Your thoughts stay right next to the passage they are about.');
    await click(mark('yellow'), 0.7);
    await wait(0.35);
    await click(action('note'), 0.5);
    await wait(0.1);
    camera(zoomAt(tool('.bar'), 1.32), 0.8);
    await wait(0.55);
    await type(NOTE, 17);
    await wait(0.35);
    await click(action('note-save'), 0.45);
    camera(HOME, 0.8);
    await wait(1.0);

    // A question to learn more about the second one.
    caption('Learn more', 'Save questions for later', 'Mark what you do not understand yet, and ask it in your own words.');
    await click(mark('green'), 0.7);
    await wait(0.35);
    await click(action('learn'), 0.5);
    await wait(0.1);
    camera(zoomAt(tool('.bar'), 1.32), 0.8);
    await wait(0.55);
    await type(QUESTION, 19);
    await wait(0.35);
    await click(action('note-save'), 0.45);
    camera(HOME, 0.8);
    await wait(1.0);

    // Bookmark a line further down.
    caption('Bookmark', 'Bookmark where you stopped', 'One click marks your place on the page.');
    glide({ x: 1120, y: 560 }, 0.8);
    scrollArticle(560, 1.2);
    await wait(1.3);
    await drag(phraseStart(PHRASE_BOOKMARK), phraseEnd(PHRASE_BOOKMARK), 0.8);
    await wait(0.4);
    await click(action('bookmark'), 0.5);
    await wait(1.3);

    // Come back later: Continue reading.
    caption('Continue reading', 'Pick up right where you left off', 'Next time, the toolbar icon takes you straight back to your bookmark.');
    scrollArticle(0, 1.0);
    await wait(0.4);
    await click(() => onStage($('extIcon')), 0.9);
    await openPopup();
    await wait(1.5);
    await click(inPopup('#jump'), 0.8);
    await wait(3.0);

    // The library in the side panel.
    caption('Library', 'Every highlight in one library', 'Open it in Chrome’s side panel with Alt+Shift+L, or in a full tab.');
    glide({ x: 1000, y: 560 }, 0.8);
    await wait(0.6);
    showKeys(1.5);
    await wait(0.8);
    await openPanel();
    await wait(1.0);
    camera(PANEL_VIEW, 0.9);
    await wait(1.2);
    await click(inPanel('.views [data-view="pages"]'), 0.8);
    await wait(1.6);

    // To learn: questions become a study list.
    caption('To learn', 'Turn questions into a study list', 'Click Got it once you understand, and watch your progress grow.');
    await click(inPanel('.views [data-view="learn"]'), 0.7);
    await wait(1.3);
    await click(gotItFor(QUESTION), 0.8);
    await wait(1.5);
    await click(inPanel('.learn-switch [data-view="done"]'), 0.7);
    await wait(2.0);

    // Search and export.
    caption('Search & export', 'Find anything. Take it anywhere.', 'Search your notes and pages, export Markdown, or back up to one file.');
    await click(inPanel('.views [data-view="pages"]'), 0.7);
    await click(inPanel('#search'), 0.6);
    await type('memory', 9);
    await wait(1.2);
    await click(inPanel('#menuButton'), 0.7);
    await wait(1.8);

    // Outro.
    showCursor(false, 0.3);
    hideCaption(0.4);
    tween(
      0.7,
      (e) => {
        $('region').style.opacity = 1 - e;
        $('region').style.transform = `translateY(${30 * e}px) scale(${lerp(1, 0.97, e)})`;
      },
      { easing: ease.in }
    );
    heroIn('outro', 0.5);
    await wait(4.6);
  }
})();
