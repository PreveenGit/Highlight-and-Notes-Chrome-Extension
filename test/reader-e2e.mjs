// Reader mode in a real headless Chrome, on pages made for its difficult cases.
//
//   node test/reader-e2e.mjs [folder for screenshots]
//
// Needs Chrome and Node 22+. Uses a temporary Chrome profile and any free port.
import assert from 'node:assert/strict';
import http from 'node:http';
import { join } from 'node:path';
import { sleep, startChrome, until } from './chrome.mjs';

const shots = process.argv[2];
const words = (n) => `Sentence ${n} of the story goes on for a while, so that this paragraph has about as many words in it as one in a real article does, and then a few more.`;
const paragraphs = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `<p id="p${from + i}">${words(from + i)}</p>`).join('\n');
const page = (title, body, head = '') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>${head}</head>${body}</html>`;

const PAGES = {
  '/blog': page('The long story | My Site', `
    <body class="has-sidebar no-js" style="margin: 3px">
      <header class="top"><h1 class="logo">My Site</h1><nav><a href="/">Home</a> <a href="/x">More</a></nav></header>
      <div class="wrap content-with-sidebar"><div class="hero"><h1>The long story</h1></div>
        <div class="cols"><main><div class="body" style="width: 300px; font-size: 9px; color: red; float: right">
          ${paragraphs(1, 5)}
          <div class="share-buttons">Share this on every network</div>
          <p class="mobile-only">Hidden by the page</p><span class="sr">For screen readers</span>
          <h2>A part <a href="#part">Copy link</a></h2><h2><a href="#whole">A linked heading</a></h2>
          ${paragraphs(6, 9)}
          <aside>Read this other story</aside><div class="relatedPosts"><a href="/r">Related story</a></div>
          <img id="avatar" src="/big.svg"><img id="photo" src="/big.svg"><button>Subscribe now</button>
          <pre>code  stays
  as it is</pre>
          <span class="katex"><span class="katex-mathml"><math><mi>x</mi></math></span><span class="katex-html" aria-hidden="true">drawn x</span></span>
          ${paragraphs(10, 30)}
        </div></main><div class="sidebar"><p id="side">${words('beside')}</p></div></div>
        <section id="comments">${Array.from({ length: 40 }, (_, i) => `<p>Comment ${i}. ${words(i)}</p>`).join('')}</section></div>
      <footer>All rights reserved</footer></body>`,
    `<meta name="author" content="Ann Writer"><link rel="stylesheet" href="/site.css"><style>body { background: rgb(1, 2, 3); color: lime; }</style>`),
  '/scroller': page('Scrolls inside itself', `<body style="height: 100vh; overflow: hidden"><div style="height: 100vh; overflow: auto"><article><h1>Scrolls inside itself</h1>${paragraphs(1, 30)}</article></div></body>`),
  '/table': page('An old page', `<body><table><tr><td><a href="/">Menu</a></td><td><table border="1"><tr><td><font size="2">${Array.from({ length: 12 }, (_, i) => words(i)).join('<br><br>')}</font></td></tr></table><table id="data"><tr><td>1</td><td>2</td></tr></table></td></tr></table></body>`),
  '/short': page('Short', '<body><h1>Hello</h1><p>Not much here.</p></body>'),
  '/app': page('App', `<body><div id="app"><article><h1>First</h1>${paragraphs(1, 12)}</article></div></body>`, '<script>const s = new CSSStyleSheet(); s.replaceSync("p { color: rgb(9, 9, 9); }"); document.adoptedStyleSheets = [s];</script>')
};
const SITE_CSS = `
  .top { position: fixed; top: 0; width: 100%; height: 60px; background: orange; } .wrap { padding-top: 80px; }
  .cols { display: grid; grid-template-columns: 1fr 300px; } main, .sidebar { min-width: 0; } #avatar { width: 40px; } #photo { width: 500px; }
  .mobile-only { display: none; } .sr, .katex-mathml { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  p { transition: color 1s; }`;
const server = http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/site.css') return res.writeHead(200, { 'content-type': 'text/css' }).end(SITE_CSS);
  if (path === '/big.svg') return res.writeHead(200, { 'content-type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#89a"/></svg>');
  // A strict policy, which must not stop the reader's own styles.
  res.writeHead(PAGES[path] ? 200 : 404, { 'content-type': 'text/html', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'" }).end(PAGES[path] || 'No page');
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const SITE = `http://127.0.0.1:${server.address().port}`;
const chrome = await startChrome({ width: 1100, height: 900 });

let failed = 0;
let passed = 0;
async function step(name, run) {
  const began = Date.now();
  try {
    await run();
    passed++;
    console.log(`ok   ${name} (${((Date.now() - began) / 1000).toFixed(1)}s)`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}\n     ${err.stack.split('\n').slice(0, 6).join('\n     ')}`);
  }
}

// Each step has an address of its own (?name), so its highlights are its own too.
async function visit(path, scheme = 'light') {
  const url = SITE + path;
  const tab = await chrome.open(url);
  await tab.size(1100, 900, scheme);
  await tab.front();
  const tell = (msg) => chrome.tell(url, msg);
  await until('the content script', async () => (await tell({ type: 'list' })).url);
  return Object.assign(tab, {
    tell,
    reader: async () => {
      const { ok } = await tell({ type: 'reader-mode' });
      await sleep(150);
      return ok;
    },
    isOpen: () => tab.run('document.documentElement.hasAttribute("data-hl-reader")'),
    css: (selector, name) => tab.run(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(name)}]`),
    seen: (selector) => tab.run(`document.querySelector(${JSON.stringify(selector)}).checkVisibility()`),
    top: (selector) => tab.run(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().top`),
    select: (selector) => tab.run(`getSelection().selectAllChildren(document.querySelector(${JSON.stringify(selector)}))`)
  });
}

try {
  await step('shows the article and nothing else', async () => {
    const tab = await visit('/blog?look');
    const before = await tab.run('document.documentElement.outerHTML');
    const look = await tab.run('JSON.stringify([...document.querySelectorAll("*")].map((e) => [getComputedStyle(e).display, getComputedStyle(e).color, e.getBoundingClientRect().width]))');
    if (shots) await tab.shot(join(shots, 'blog-page.png'));
    assert.equal(await tab.reader(), true);
    if (shots) await tab.shot(join(shots, 'blog-reader.png'));
    const text = await tab.text();
    for (const part of ['The long story', 'Sentence 1 ', 'Sentence 30 ', 'A part', 'A linked heading', 'code  stays\n  as it is']) assert.ok(text.includes(part), `shows "${part}"`);
    for (const part of ['My Site', 'Home', 'Share this', 'Hidden by', 'For screen', 'Copy link', 'other story', 'Related story', 'Subscribe', 'Comment 1', 'beside', 'rights', 'drawn x']) assert.ok(!text.includes(part), `leaves out "${part}"`);
    assert.equal(await tab.seen('math'), true);
    assert.equal(await tab.css('html', 'backgroundColor'), 'rgb(255, 255, 255)');
    assert.equal(await tab.css('#p1', 'color'), 'rgb(32, 33, 36)');
    assert.equal(await tab.css('#p1', 'fontSize'), '19px');
    assert.ok((await tab.run('document.querySelector("#p1").getBoundingClientRect().width')) > 600);
    assert.equal(Math.round(parseFloat(await tab.css('#avatar', 'width'))), 40);
    assert.ok((await tab.run('document.querySelector("#photo").getBoundingClientRect().width')) > 600);

    assert.equal(await tab.reader(), true);
    assert.equal(await tab.isOpen(), false);
    await until('the change of looks to end', async () => !(await tab.run('document.documentElement.hasAttribute("data-hl-reader-switch")')));
    assert.equal(await tab.run('document.documentElement.outerHTML'), before, 'the page is as it was');
    assert.equal(await tab.run('JSON.stringify([...document.querySelectorAll("*")].map((e) => [getComputedStyle(e).display, getComputedStyle(e).color, e.getBoundingClientRect().width]))'), look, 'and looks as it did');
    await tab.close();
  });

  await step('highlights are the same in both', async () => {
    const tab = await visit('/blog?marks');
    await tab.select('#p2');
    assert.equal((await tab.tell({ type: 'highlight-selection' })).ok, true);
    await tab.reader();
    assert.equal(await tab.css('#p2 mark', 'backgroundColor'), 'rgb(255, 241, 118)');
    assert.equal(await tab.css('#p2 mark', 'color'), 'rgb(17, 17, 17)');
    // One made in the reader with the mouse, and its note.
    const box = await tab.run('(({ left, top }) => ({ left, top }))(document.querySelector("#p4").getBoundingClientRect())');
    await tab.drag(box.left + 2, box.top + 16, box.left + 380, box.top + 16);
    await sleep(100);
    assert.equal((await tab.tell({ type: 'highlight-selection' })).ok, true);
    assert.equal(await tab.run('document.querySelectorAll("#p4 mark").length'), 1);
    const chosen = await tab.run('document.querySelector("#p4 mark").textContent');
    await tab.reader();
    assert.equal(await tab.run('document.querySelector("#p4 mark").textContent'), chosen);
    await tab.close();
    const again = await visit('/blog?marks');
    await until('both to come back', () => again.run('document.querySelectorAll("#p2 mark, #p4 mark").length === 2'));
    assert.equal(await again.run('document.querySelector("#p4 mark").textContent'), chosen);
    await again.close();
  });

  await step('a highlight outside the article closes the reader to show it', async () => {
    const tab = await visit('/blog?outside');
    await tab.select('#side');
    await tab.tell({ type: 'highlight-selection' });
    await tab.select('.share-buttons');
    await tab.tell({ type: 'highlight-selection' });
    await tab.reader();
    assert.equal(await tab.seen('.share-buttons'), true, 'something highlighted is not hidden');
    const { highlights } = await tab.tell({ type: 'list' });
    const side = highlights.find((h) => h.text.includes('beside'));
    assert.equal((await tab.tell({ type: 'scroll-to', id: side.id })).ok, true);
    assert.equal(await tab.isOpen(), false);
    await tab.close();
  });

  await step('keeps your place, both ways', async () => {
    for (const path of ['/blog?place', '/scroller?place']) {
      const tab = await visit(path);
      await tab.run('document.querySelector("#p8").scrollIntoView({ block: "start" }); scrollBy(0, -100)');
      await tab.reader();
      const inside = await tab.top('#p8');
      assert.ok(inside > -60 && inside < 320, `${path} in the reader: ${inside}`);
      await tab.run('document.querySelector("#p13").scrollIntoView({ block: "start" }); scrollBy(0, -100)');
      await tab.reader();
      const back = await tab.top('#p13');
      assert.ok(back > -60 && back < 320, `${path} back on the page: ${back}`);
      await tab.close();
    }
  });

  await step('the buttons, and Escape', async () => {
    const tab = await visit('/blog?buttons');
    await tab.reader();
    const x = (await tab.run('document.documentElement.clientWidth')) - 39;
    const press = async (y) => { await tab.click(x, y); await sleep(80); };
    await press(83 + 0); // larger
    assert.equal(await tab.css('#p1', 'fontSize'), '21px');
    await press(121); // smaller
    await press(121);
    assert.equal(await tab.css('#p1', 'fontSize'), '17px');
    await press(159); // font
    assert.match(await tab.css('#p1', 'fontFamily'), /system-ui/);
    for (const [theme, color] of [['light', 'rgb(255, 255, 255)'], ['sepia', 'rgb(248, 240, 223)'], ['dark', 'rgb(27, 28, 31)']]) {
      await press(197);
      assert.equal(await tab.run('document.documentElement.getAttribute("data-hl-reader")'), theme);
      assert.equal(await tab.css('html', 'backgroundColor'), color);
      if (shots) await tab.shot(join(shots, `theme-${theme}.png`));
    }
    const saved = await chrome.ext.run('chrome.storage.local.get("settings").then((s) => s.settings.reader)');
    assert.deepEqual(saved, { size: 17, font: 'sans', theme: 'dark' });
    // Clicks faster than they're saved: none is undone by an older value coming back.
    await chrome.ext.run('void (window.slow = setInterval(() => chrome.storage.local.set({ x: "x".repeat(2e6) }), 5))');
    for (let i = 0; i < 3; i++) await tab.click(x, 83);
    for (let i = 0; i < 6; i++) { assert.equal(await tab.css('#p1', 'fontSize'), '23px', 'fast clicks'); await sleep(60); }
    await chrome.ext.run('clearInterval(window.slow), chrome.storage.local.remove("x")');
    await sleep(900);
    assert.equal(await tab.css('#p1', 'fontSize'), '23px', 'and it stays');
    for (let i = 0; i < 3; i++) await tab.click(x, 121);
    await sleep(900);
    // Escape closes the toolbar first, then the reader.
    await tab.run('scrollTo(0, 0)');
    const top = await tab.top('#p3');
    await tab.drag(330, top + 12, 600, top + 12);
    await sleep(150);
    await tab.key('Escape');
    assert.equal(await tab.isOpen(), true);
    await tab.key('Escape');
    assert.equal(await tab.isOpen(), false);
    await tab.reader();
    assert.equal(await tab.css('#p1', 'fontSize'), '17px', 'remembered');
    await press(39); // close
    assert.equal(await tab.isOpen(), false);
    await chrome.ext.run('chrome.storage.local.get("settings").then(({ settings }) => chrome.storage.local.set({ settings: { ...settings, reader: undefined } }))');
    await tab.close();
  });

  await step('follows the device\'s dark theme', async () => {
    const tab = await visit('/blog?dark', 'dark');
    await tab.reader();
    assert.equal(await tab.css('html', 'backgroundColor'), 'rgb(27, 28, 31)');
    await tab.size(1100, 900, 'light');
    await until('light', async () => (await tab.css('html', 'backgroundColor')) === 'rgb(255, 255, 255)');
    await tab.close();
  });

  await step('pages that keep changing', async () => {
    const tab = await visit('/app?changes');
    await tab.reader();
    assert.equal(await tab.css('#p1', 'color'), 'rgb(32, 33, 36)');
    await tab.run(`document.head.insertAdjacentHTML('beforeend', '<style>p { border: 9px solid red; }</style>');
      document.body.insertAdjacentHTML('beforeend', '<div id="popup" style="position: fixed; inset: 0">Sign up!</div>');
      document.querySelector('#p3').insertAdjacentHTML('afterend', '<div class="ad-slot" id="ad">An ad</div>')`);
    await until('the ad to go', async () => !(await tab.seen('#ad')));
    assert.equal(await tab.seen('#popup'), false);
    assert.equal(await tab.css('#p1', 'borderTopWidth'), '0px');
    // The page draws the article again.
    await tab.run(`document.querySelector('#app').innerHTML = '<article><h1>Second</h1>' + ${JSON.stringify(paragraphs(41, 52))} + '</article>'`);
    await until('the new article', async () => (await tab.isOpen()) && (await tab.text()).includes('Sentence 45') && (await tab.css('#p41', 'color')) === 'rgb(32, 33, 36)');
    // Going to another page closes it.
    await tab.run('history.pushState({}, "", "/app?other"); document.querySelector("#p41").append("!")');
    await until('it to close', async () => !(await tab.isOpen()));
    assert.equal(await tab.css('#p41', 'borderTopWidth'), '9px', 'the page has its styles back');
    assert.equal(await tab.css('#p41', 'color'), 'rgb(9, 9, 9)');
    assert.equal(await tab.run('document.querySelectorAll("[data-hl-r], hl-reader").length'), 0);
    await tab.close();
  });

  await step('old pages laid out with tables', async () => {
    const tab = await visit('/table');
    await tab.reader();
    assert.ok(!(await tab.text()).includes('Menu'));
    assert.equal(await tab.css('font', 'fontSize'), '19px');
    assert.equal(await tab.run('Math.max(...[...document.querySelectorAll("td")].filter((e) => e.contains(document.querySelector("font"))).map((e) => parseFloat(getComputedStyle(e).borderTopWidth)))'), 0);
    if (await tab.seen('#data')) assert.equal(await tab.css('#data td', 'display'), 'table-cell');
    await tab.close();
  });

  // The popup itself, in a page of the extension that isn't in front, so the tab it acts on
  // is the one that is.
  await step('the button in the popup', async () => {
    const popup = async (run) => {
      await chrome.ext.run(`new Promise((ok) => { document.querySelector('#popup')?.remove(); const f = document.createElement('iframe'); f.id = 'popup'; f.src = '/popup/popup.html'; f.onload = ok; document.body.append(f); })`);
      const label = () => chrome.ext.run(`document.querySelector('#popup').contentDocument.querySelector('#reader span').textContent`);
      await until('the popup', () => chrome.ext.run(`!document.querySelector('#popup').contentDocument.querySelector('#page').hidden`));
      await run(label, () => chrome.ext.run(`document.querySelector('#popup').contentDocument.querySelector('#reader').click()`));
    };
    const tab = await visit('/blog?popup');
    await popup(async (label, click) => {
      assert.equal(await label(), 'Reader mode');
      await click();
      await until('the reader', tab.isOpen);
    });
    await popup(async (label, click) => {
      assert.equal(await label(), 'Close reader mode');
      await click();
      await until('it to close', async () => !(await tab.isOpen()));
    });
    await tab.close();
    const short = await visit('/short?popup');
    await popup(async (label, click) => {
      await click();
      await until('an answer', async () => (await label()) === 'No article found on this page');
    });
    await short.close();
  });

  await step('no article: says so, and leaves the page alone', async () => {
    const tab = await visit('/short');
    assert.equal(await tab.reader(), false);
    assert.equal(await tab.isOpen(), false);
    await tab.close();
  });
} finally {
  await chrome.stop();
  server.close();
}
console.log(failed ? `FAIL ${failed}/${failed + passed}` : `PASS ${passed}`);
process.exitCode = failed ? 1 : 0;
