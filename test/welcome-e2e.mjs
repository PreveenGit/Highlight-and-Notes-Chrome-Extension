// The welcome page in a real headless Chrome, from the first install to the last step.
//
//   node test/welcome-e2e.mjs [folder for screenshots]
//
// Needs Chrome and Node 22+. Uses a temporary Chrome profile, and never opens the website.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { sleep, startChrome, until } from './chrome.mjs';

const shots = process.argv[2];
const chrome = await startChrome({ width: 1366, height: 768 });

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

const URL_ = await chrome.ext.run("chrome.runtime.getURL('welcome/welcome.html')");

// The page with Chrome's pin and new tabs under the test's control.
async function visit(scheme = 'light', width = 1366, height = 768) {
  const tab = await chrome.open(URL_);
  await tab.size(width, height, scheme);
  await tab.front();
  await until('the highlighter', () => tab.run('!!HL.started && !!HL.toolbar'));
  await tab.run(`window.pinned = false; window.opened = [];
    chrome.action.getUserSettings = async () => ({ isOnToolbar: window.pinned });
    chrome.tabs.create = async ({ url }) => void window.opened.push(url);`);
  const run = tab.run.bind(tab);
  return Object.assign(tab, {
    // The middle of the first line of an element, clicked with the mouse.
    press: async (selector) => {
      const [x, y] = await run(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); e.scrollIntoView({ block: 'nearest' }); const r = e.getClientRects()[0]; return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      await tab.click(x, y);
      await sleep(60);
    },
    say: (selector) => run(`document.querySelector(${JSON.stringify(selector)}).textContent.trim()`),
    step: () => run("[...document.querySelectorAll('.step')].findIndex((s) => !s.hidden) + 1"),
    marked: () => run("[...document.querySelectorAll('#passage li')].map((li) => +li.classList.contains('done')).join('')"),
    marks: () => run("[...document.querySelectorAll('#practice mark')].map((m) => m.textContent).join('|')"),
    toolbar: () => run('HL.toolbar.isOpen()'),
    // Presses a color on the real toolbar. Its buttons are in a closed shadow root, so they
    // are found by where the toolbar takes the mouse: the first row above the selection.
    pick: async (nth) => {
      const at = await run(`(() => {
        const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && e.parentElement === document.documentElement && e !== document.body; };
        const line = getSelection().getRangeAt(0).getClientRects()[0];
        for (let y = line.top - 2; y > line.top - 90; y -= 2) for (let x = line.left - 200; x < line.right; x += 2) if (hit(x, y)) { let left = x; while (hit(left - 2, y - 12)) left -= 2; return [left, y - 16]; }
      })()`);
      assert.ok(at, 'the toolbar is above the text');
      await tab.click(at[0] + 18 + 27 * (nth - 1), at[1]);
      await sleep(80);
    },
    look: async (name) => {
      if (!shots) return;
      await sleep(750); // the marker strokes
      await tab.shot(join(shots, `${name}.png`));
    }
  });
}
const visible = (tab, selector) => tab.run(`document.querySelector(${JSON.stringify(selector)}).checkVisibility()`);
const stored = () => chrome.ext.run('chrome.storage.local.get(null)');

try {
  await step('opens on the first install, once', async () => {
    const own = () => chrome.ext.run(`chrome.tabs.query({}).then((tabs) => tabs.filter((t) => (t.url || t.pendingUrl || '') === ${JSON.stringify(URL_)}).length)`);
    await until('the welcome tab', async () => (await own()) === 1);
    const version = await chrome.ext.run('chrome.runtime.getManifest().version');
    await until('no "New" dot for a new user', async () => (await stored()).settings?.guideSeen === version.split('.').slice(0, 2).join('.'));
    assert.equal((await stored()).settings.migrations.learnQuestions, true, 'and the other setting made on install is kept');
  });

  await step('1. a highlight made with the mouse marks the first line in its color', async () => {
    const tab = await visit();
    await tab.look('1-start');
    assert.equal(await tab.step(), 1);
    assert.equal(await visible(tab, '#tried'), false);
    const [x1, x2, y] = await tab.run(`(() => { const text = document.querySelector('#practice p').firstChild; const at = (word, end) => { const i = text.data.indexOf(word) + (end ? word.length : 0); const r = document.createRange(); r.setStart(text, i); r.setEnd(text, i + 1); return r.getBoundingClientRect(); }; const a = at('For'), b = at('nearby.', true); return [a.left + 1, b.left - 1, a.top + a.height / 2]; })()`);
    await tab.drag(x1, y, x2, y);
    await until('the toolbar', tab.toolbar);
    await tab.look('1-toolbar');
    await tab.pick(2);
    assert.match(await tab.marks(), /^For centuries, readers kept a pencil nearby\.?$/);
    const color = await tab.run("getComputedStyle(document.querySelector('#practice mark')).backgroundColor");
    assert.equal(await tab.run("(() => { const d = document.createElement('i'); d.style.color = getComputedStyle(document.querySelector('#passage li')).getPropertyValue('--hl'); document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; })()"), color, 'the line has the color that was picked');
    assert.equal(await tab.marked(), '1000');
    assert.equal(await tab.say('#tryTitle'), "That's a highlight");
    assert.equal(await visible(tab, '#showMe'), false);
    await tab.look('1-done');
    await tab.press('#practice mark');
    await until('the toolbar on the highlight', tab.toolbar);
    const id = await tab.run('HL.store.all()[0].id');
    await tab.run(`HL.store.setNote(${JSON.stringify(id)}, 'Start doing this').then(() => document.querySelector('#practice mark').classList.add('hl-note-badge'))`);
    await until('the page to notice the note', async () => /Your note stays with it/.test(await tab.say('#tryText')));
    assert.deepEqual(Object.keys(await stored()).filter((k) => k.startsWith('hl:')), [], 'the practice saves nothing');
    await tab.press('#tried');
    assert.equal(await tab.step(), 2);
    await tab.close();
  });

  await step('"Show me how" selects a sentence and brings up the real toolbar', async () => {
    const tab = await visit();
    await tab.run("window.shown = []; { const show = HL.toolbar.show; HL.toolbar.show = (...a) => { window.shown.push(String(getSelection())); show(...a); }; }");
    await tab.press('#showMe');
    await until('the toolbar', tab.toolbar);
    assert.deepEqual(await tab.run('window.shown'), ['Marking a sentence is a tiny decision: this matters.'], 'once, at the end');
    assert.equal(await tab.say('#tryTitle'), 'Now pick a color');
    await tab.look('1-show-me');
    // Also for someone who has switched the toolbar off for pages.
    await tab.run('HL.setSettings({ showToolbar: false, enabled: false })');
    await sleep(100);
    await tab.press('#showMe');
    assert.equal(await tab.toolbar(), false);
    await until('the toolbar, although it is off', tab.toolbar);
    await tab.run('HL.setSettings({ showToolbar: true, enabled: true })');
    // Leaving the step puts the toolbar away.
    await tab.press('#passage li:nth-child(3) button');
    assert.equal(await tab.toolbar(), false);
    assert.equal(await tab.step(), 3);
    await tab.close();
  });

  await step('2. follows the pin by itself', async () => {
    const tab = await visit();
    await tab.press('#passage li:nth-child(2) button');
    await until('the state', async () => (await tab.say('#pinState')).startsWith('Not pinned yet'));
    assert.equal(await tab.say('#pinned'), 'Continue without pinning');
    assert.equal(await visible(tab, '.landed'), false);
    await tab.look('2-not-pinned');
    await tab.run('window.pinned = true');
    await until('the pin', async () => (await tab.say('#pinState')).startsWith('Pinned.'));
    assert.equal(await tab.say('#pinned'), 'Continue');
    assert.equal(await visible(tab, '.landed'), true);
    assert.equal(await tab.marked(), '0100');
    await tab.look('2-pinned');
    await tab.run('window.pinned = false');
    await until('the pin to go', async () => (await tab.marked()) === '0000');
    await tab.press('#pinned');
    assert.equal(await tab.step(), 3);
    assert.equal(await tab.marked(), '0100', 'going on without it is fine');
    await tab.close();
  });

  await step('3. this computer', async () => {
    const tab = await visit();
    await tab.press('#passage li:nth-child(3) button');
    await until('the choice', async () => (await tab.say('#chosen')) === 'Keep them here');
    await tab.press('#chosen');
    assert.equal(await tab.step(), 4);
    assert.deepEqual(await tab.run('window.opened'), []);
    await tab.close();
  });

  await step('3. an account: opens the sign-in and follows along', async () => {
    const tab = await visit();
    await tab.press('#passage li:nth-child(3) button');
    await tab.press('.home:nth-child(2)');
    await until('the button', async () => (await tab.say('#chosen')) === 'Connect an account');
    assert.match(await tab.say('#homeText'), /nothing is sent until you start sync.*aren't end-to-end encrypted/);
    await tab.look('3-everywhere');
    await tab.press('#chosen');
    assert.deepEqual(await tab.run('window.opened'), ['https://highlight.preveenchandran.in/connect']);
    assert.equal(await tab.step(), 3, 'stays for the answer');
    await until('the wait', async () => /Finish signing in/.test(await tab.say('#homeText')));
    const account = { key: 'none', email: 'ann@site.test', browser: 'Chrome', status: 'pending', images: false };
    await tab.run(`HL.syncState.connect(${JSON.stringify(account)})`);
    await until('the account', async () => /Connected to ann@site\.test\. Click Start sync/.test(await tab.say('#homeText')));
    await tab.press('#again');
    assert.match((await tab.run('window.opened'))[1], /^chrome-extension:.*\/sync\/sync\.html$/);
    await tab.run("HL.syncState.patch({ status: 'on' })");
    await until('sync', async () => (await tab.say('#homeText')) === 'Connected. Your highlights sync to ann@site.test.');
    assert.equal(await tab.run("document.getElementById('here').disabled"), true);
    await tab.press('#chosen');
    assert.equal(await tab.step(), 4);
    await tab.run('HL.syncState.clear()');
    await tab.close();
  });

  await step('4. the shortcuts Chrome has, the library and the guide', async () => {
    const tab = await visit();
    await tab.press('#skip');
    assert.equal(await tab.step(), 4);
    assert.equal(await tab.marked(), '0001');
    const real = await tab.run("chrome.commands.getAll().then((all) => all.filter((c) => c.shortcut && c.name !== '_execute_action').length)");
    assert.equal(await tab.run("document.querySelectorAll('#keys li').length"), real);
    assert.equal(await tab.say('#keys li'), 'Highlight the selected textAltShiftH');
    await tab.look('4-ready');
    await tab.press('#library');
    assert.match((await tab.run('window.opened'))[0], /^chrome-extension:.*\/library\/library\.html$/);
    await tab.press('.step:not([hidden]) a');
    await until('the guide', () => tab.run("location.pathname === '/guide/guide.html' && document.readyState === 'complete'"));
    await tab.press('.replay');
    await until('the welcome again', () => tab.run("location.pathname === '/welcome/welcome.html' && document.readyState === 'complete'"));
    await tab.close();
  });

  await step('fits every size, and the text is readable in both themes', async () => {
    const LOW = `(() => {
      const rgb = (c) => c.match(/[\\d.]+/g).map(Number);
      const light = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const low = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const e = walker.currentNode.parentElement;
        if (!walker.currentNode.data.trim() || !e.checkVisibility({ visibilityProperty: true }) || e.closest('script, svg, :disabled') || e.closest('.home:has(:disabled)')) continue;
        let back = [255, 255, 255];
        for (let b = e; b; b = b.parentElement) {
          const css = getComputedStyle(b);
          const stroke = css.backgroundImage.match(/rgb\\([^)]+\\)/);
          if (stroke && !css.backgroundSize.startsWith('0%')) { back = rgb(stroke[0]); break; }
          const c = rgb(css.backgroundColor);
          if (c.length < 4 || c[3] > 0.9) { back = c; break; }
        }
        const [a, z] = [light(rgb(css2(e)).slice(0, 3)), light(back.slice(0, 3))];
        const ratio = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
        if (ratio < 4.5) low.push(walker.currentNode.data.trim().slice(0, 30) + ' ' + ratio.toFixed(2));
      }
      function css2(e) { return getComputedStyle(e).color; }
      return low;
    })()`;
    for (const scheme of ['light', 'dark']) {
      const tab = await visit(scheme);
      for (const i of [1, 2, 3, 4]) {
        await tab.press(`#passage li:nth-child(${i}) button`);
        await sleep(700); // colors fade
        assert.deepEqual(await tab.run(LOW), [], `${scheme}, step ${i}`);
        if (scheme === 'dark') await tab.look(`dark-${i}`);
      }
      if (scheme === 'light')
        for (const [width, height] of [[360, 740], [700, 900], [1024, 700], [1280, 720], [1920, 1000]]) {
          await tab.size(width, height, scheme);
          for (const i of [1, 2, 3, 4]) {
            await tab.press(`#passage li:nth-child(${i}) button`);
            await sleep(60);
            const at = `${width}x${height}, step ${i}`;
            assert.equal(await tab.run('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true, `${at} scrolls sideways`);
            assert.equal(await tab.run("[...document.querySelectorAll('#passage span')].every((s) => s.getClientRects().length === 1)"), true, `${at} breaks a line`);
            if (width === 360 || width === 1920) await tab.look(`${width}-${i}`);
          }
        }
      await tab.close();
    }
  });
} finally {
  await chrome.stop();
}
console.log(failed ? `FAIL ${failed}/${failed + passed}` : `PASS ${passed}`);
process.exit(failed ? 1 : 0);
