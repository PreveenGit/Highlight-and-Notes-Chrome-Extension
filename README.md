# Highlight & Library — a Chrome extension

Read the web the way you read a good book. Highlight text and save images and screenshots on any page, add notes, bookmark your place and mark what to learn later. Everything is saved on your computer and comes back when you return to the page. It's called **Highlight** for short, in the popup, the guide and below.

**[Add to Chrome](https://chromewebstore.google.com/detail/hmkkngoakbmjbglnjohkjlaibagmkadl)** · [Watch the one-minute demo](https://youtu.be/_cOnm1jZRQc) · [Product page](https://preveenchandran.in/extensions/highlight) · [Privacy policy](https://preveengit.github.io/Highlight-and-Notes-Chrome-Extension/privacy-policy.html)

![An article with highlights in several colors, note badges and a bookmarked line, with the Highlight toolbar open over a selected sentence](store/screenshots/1-highlight.png)

## Features

- **Highlight in color.** Select text and pick a color, or press **Alt+Shift+H**. Add up to five colors of your own.
- **Formatting stays.** Bold, italics, links, lists, headings, quotes and code look the same in your library and exports as on the page.
- **Images.** Right-click a picture to save it with your highlights, with its own color, note, topics or question.
- **Screenshots.** Press **Alt+Shift+S** and drag over any part of a page to save a picture of it.
- **Notes.** Write your thoughts next to any highlight, on the page or in the library. **Alt+Shift+M** highlights the selected text and opens its note.
- **Topics.** Tag highlights with subjects like memory or design, then filter, search and export by topic.
- **Bookmark your place.** Mark the line where you stopped. Next time, **Continue reading** scrolls straight back to it.
- **Learn more later.** Mark a passage you don't understand yet and write down your question. **Got it** moves it to your Learned list, and a progress bar fills up.
- **Flashcards.** Learned passages with a question come back for review: tomorrow, then after longer and longer breaks as you remember them.
- **One library.** Every highlight from every page, in Chrome's side panel (**Alt+Shift+L**) or a full tab. Search, filter by color, topic, website or date, choose which details to show, and jump back to any passage.
- **Progress and streaks.** Set a daily goal and keep a streak going. The Timeline shows your last 7 days and this week compared with last week.
- **Export and back up.** Export as a PDF, a web page (HTML) or Markdown for Obsidian and Notion, or save everything to one backup file and import it on another computer.
- **On any device, if you like.** Connect a free account to see your highlights at [highlight.preveenchandran.in](https://highlight.preveenchandran.in). Edit them and review flashcards there too, or connect Chrome on another computer: every change shows up everywhere. Sync is off until you turn it on.
- **Private by default.** Your highlights stay in Chrome's local storage on your computer unless you turn on sync. No account needed, no tracking, no ads.

## Install

Install it from the **[Chrome Web Store](https://chromewebstore.google.com/detail/hmkkngoakbmjbglnjohkjlaibagmkadl)**. It's free and works in Chrome on a computer.

A short welcome opens when you first install it: make a practice highlight, pin the button, choose between keeping highlights on this computer and syncing them, and see the shortcuts. The full guide, with every feature and answers to common questions, is behind the **?** in the toolbar popup and **How Highlight works** in the library's **⋮** menu. You can replay the welcome from there.

Reload any tabs that were already open: the extension only starts in pages loaded after it is installed. To use it on local `file://` pages, open the extension's **Details** in `chrome://extensions` and turn on **Allow access to file URLs**.

When you install it, Chrome warns that it can "read and change all your data on all websites". Highlight needs that access to draw your highlights on the pages you read and bring them back when you return. It reads page text only on your computer. Only what you highlight is saved, and it's uploaded only if you turn on sync.

To run your own copy from this folder instead, see [Development](#development).

## Use

- **Highlight:** select text and click a color in the toolbar that pops up. Or press **Alt+Shift+H** to use your last color. Add up to five colors of your own from the popup (the **+** after the colors) or the library, by color code (like `#C4B5FD`) or with the color picker.
- **Change or remove:** click a highlight to recolor it, copy it (with its formatting), or delete it.
- **Reader mode:** click the toolbar icon, then **Reader mode**, to see only the article. The buttons on the right set the text size, the font and light, sepia or dark colors (the first setting follows your device). Highlighting, notes, bookmarks and images work as usual. **Esc** or ✕ brings the page back, at the place you were reading. There's no shortcut until you set one at `chrome://extensions/shortcuts`, because Chrome lets an extension suggest only four.
- **Images:** right-click a picture and choose **Save image to Highlight**. The toolbar opens for its color, note, topics or question, and the picture gets an outline in its color. To open the toolbar again, move the mouse over the picture and click the round button in its top left corner; a click on the picture itself still does what the page meant it to do. Some websites don't let extensions read their picture files. Then the picture is saved as it looks on your screen, so only the visible part.
- **Screenshots:** press **Alt+Shift+S**, right-click an empty part of the page and choose **Save a screenshot to Highlight…**, or click **Save a screenshot** in the popup. Then drag over what you want to keep, press **Enter** for everything you can see, or **Esc** to cancel. You can scroll before you start dragging, and menus on the page stay open. The toolbar opens for its color, note, topics or question. The page itself stays unmarked: move the mouse over that part (for a large screenshot, near its top left corner) and a round button opens the toolbar again. In the library, clicking a screenshot scrolls the page to that place and outlines it.
- **Notes:** click a highlight, then the speech-bubble button, and type your note. Or select text and press **Alt+Shift+M** to highlight it (in your last color) and write the note in one go; after clicking a highlight, the shortcut opens its note. A small badge marks highlights with notes; hover over one to read it. You can also add or edit notes in the library.
- **Topics:** click a highlight, then the tag button, and type topics separated by commas (or click one you've used). In the library, click a topic to see only those highlights, or search `#topic`.
- **Bookmark:** select a line and click the bookmark button in the toolbar. A **Resume** tag marks the line, and each page keeps one bookmark. When you come back, click the toolbar icon, then **Continue reading**: the page scrolls to that line.
- **Learn more:** click the graduation-cap button on a passage and write down your question. A **?** badge marks it on the page, and the library's **To learn** tab collects these passages from every page. Click **Got it** once you understand: the passage moves to your **Learned** list with the date, and you can write down what you learned. **Learn again** puts it back on the list.
- **Review:** a learned passage with a question is a flashcard. The next day it's due under **Review**, next to Learned in the library's **To learn** tab, and the popup shows how many cards are waiting. Read the question, click **Show answer** (or press Space), then **Forgot**, **Hard** or **Knew it** (1, 2, 3). A round has up to 10 cards; a forgotten card comes back at the end of it, and again the next day. **Undo** takes back your last answers. The search and filters narrow the cards, so you can review one topic. With nothing due, **Practice now** goes through the next cards early without moving their dates, unless you forget one.
- **On/off switch**, at the top of the popup: off means no toolbar and no shortcut on any page, and the icon shows OFF. Saved highlights stay on the page, and the popup and library still work.
- **Popup** (toolbar icon): your streak and today's goal at the top (click for the Timeline), **Continue reading** if the page has a bookmark, then the page's highlights. Click one to jump to it, ✕ to delete it, plus **Copy as Markdown** and **Clear page**. Settings hold the default color, whether the toolbar shows when you select text (and whether it also does in text you're writing), the daily goal, the shortcuts and a link to change them (`chrome://extensions/shortcuts`), and how much space your highlights, images and screenshots take on your computer.
- **Library** — every highlight on every page. Open it in the **side panel** with the popup's side-panel button or **Alt+Shift+L**, or in a **full tab** with the popup's other button (or **Open in a tab** inside the side panel).
  - **This page** (side panel only) follows the tab you're on. **All pages** shows one card per page. **To learn** lists the passages to learn, and its switch shows the ones you've learned, and the flashcards to review. **Timeline** lists every highlight, newest first, under a progress card: your streak, today's goal and the last 7 days (highlights made and passages learned), worked out from the dates already stored.
  - Search matches highlight text, notes, topics, page titles and URLs (every word must match; `#word` matches topics starting with it). You can filter by color and by topic, and sort by newest, oldest, site or most highlights.
  - In the side panel the filters are under the **filter button** beside the search; in a wide tab they're always beside your highlights. Besides colors and topics there's one website, and dates (today, last 7 or 30 days, this year, or days you choose). They go by the day you made a highlight, and in Learned and Review by the day you learned it. Once you've saved an image, another shows only images or only text. The button shows how many are on, and while the filters are closed each one is listed under the views, to take off with a click. **This page** has no website filter.
  - Click a highlight to jump to it: on the current tab it scrolls there, otherwise the page opens in a new tab and scrolls once the highlight is restored.
  - Highlights keep the formatting of the page: paragraphs, line breaks, bold, italics, links, lists, headings, quotes and code. Long ones are cut short, with **Show more**. Highlights made before version 1.16 are plain text.
  - A saved image shows with its description or caption, which the search finds too. **View larger** opens it over the library, and **Copy image** copies the picture.
  - Recolor, copy or delete single highlights, or copy/delete a whole page's. Deleting shows **Undo** for a few seconds. Open tabs update right away.
  - The **⋮** menu exports what you see, with the search and filters applied, as a PDF, a web page (HTML) or Markdown. Its first line says how many highlights that is. **Export PDF** opens the highlights in a tab with Chrome's print window: choose **Save as PDF** as the printer. The web page is one file that works offline, with your images in it. Markdown can't hold pictures, so it links to them on their website. The menu also exports everything as a JSON backup, and imports a backup. Importing merges: highlights you already have are kept and skipped.
  - **Choose what to show**, in the same menu, hides details you don't need: website icons, website names, dates and times, notes, topics, Learn more, and the quick buttons under a highlight. It only changes the library, in every tab and the side panel. The To learn tab keeps its questions, a search still shows the hidden note or topic it found, and exports include everything.

Highlights can't be added on Chrome's own pages (`chrome://…`), the Chrome Web Store or the built-in PDF viewer, inside plain text boxes (`<input>`, `<textarea>`), or in editors that draw their own text, like Google Docs.

Text you can edit (email drafts, documents, ChatGPT's writing blocks and prompts) works a little differently. The toolbar opens below the selection, and underlines replace the badges: dotted for a note, wavy for Learn more and solid for the bookmark. There is no hover text. To keep the toolbar away while you write, switch off **Show it while writing too** in the popup's Settings; the shortcut still works. Editing the highlighted words themselves takes the highlight off the page, but it stays in the library.

## How it works

| File | Role |
| --- | --- |
| `manifest.json` | Manifest V3: content scripts on all pages, side panel, keyboard commands; permissions `storage`, `unlimitedStorage`, `sidePanel`, `favicon`, `contextMenus`, `activeTab` |
| `shared/common.js` | Color palette, storage keys, message types, settings, page keys, shared storage writes (used everywhere) |
| `shared/rich.js`, `shared/rich.css` | Formatted text: checks it, shows it, and turns it into HTML, Markdown or plain text for copying and exports |
| `shared/pictures.js` | The copies of saved images, in the extension's own IndexedDB |
| `shared/theme.css` | Color tokens for the popup, the sync page and Export PDF (light and dark) |
| `shared/brand.css` | Color tokens and typefaces of the library, the welcome page and the guide (light and dark) |
| `shared/fonts.css`, `fonts/` | The typefaces of those three, Lexend and Atkinson Hyperlegible, bundled so nothing loads from the internet; licenses in `fonts/LICENSES.txt` |
| `content/guard.js` | Runs first on every page and keeps typing in the note box away from the page's own key handlers |
| `content/anchor.js` | Converts a selection into a saveable anchor and finds it again |
| `content/capture.js` | Reads the formatting of a selection |
| `content/marker.js` | Wraps / unwraps the `<mark class="hl-mark">` elements |
| `content/painter.js` | Paints highlights in editable text without changing it |
| `content/images.js` | Saved images: reads the picture, finds it again and draws its outline |
| `content/area.js` | Screenshots: dragging over a part of the page, and remembering where that was |
| `content/store.js` | Per-page storage, and syncing with changes made elsewhere |
| `content/toolbar.js` | Floating toolbar and note box (closed Shadow DOM, so page CSS can't touch it) |
| `content/main.js` | Wiring: selection events, restore on load, messages |
| `content/article.js` | Finds the article on a page, for reader mode |
| `content/reader.js`, `content/reader.css` | Reader mode |
| `content/highlight.css` | Highlight styles |
| `background.js` | Keyboard commands (highlight the selection, with or without a note, save a screenshot, and open the side panel); the right-click menu, screenshots and storage for saved images; opens the welcome page on first install, and has Chrome open the website's goodbye page when the extension is removed |
| `popup/` | The toolbar popup |
| `library/` | The library page (side panel and tab); `data.js` holds its search, filter, sort, export and import logic; `print.html` is the page behind Export PDF. `arrange()` in `library.js` moves the views and filters beside the highlights in a tab at least 900 px wide |
| `welcome/` | The welcome page: four steps, with a practice article that runs the real highlighter without saving anything |
| `guide/` | The built-in guide, with a practice area that runs the real highlighter without saving anything |

**Saving.** Each page is stored under the key `hl:<url>` (the `#hash` and `utm_*` parameters are dropped, so they count as the same page). Every highlight keeps its color, the date it was made and two anchors: its character offsets in the page text, and a quote — the exact text plus 32 characters of context on each side. A note, topics, the bookmark, the Learn more state and the review schedule are optional fields on the same highlight, so they move and back up with it. Settings, including custom colors, the daily goal and the details hidden in the library, are under `settings`.

**Formatting.** The plain text of a highlight is always saved; search, previews and restoring use only that. If the passage has formatting, the highlight also gets a `rich` field: a list of paragraphs, headings, list items, quotes and code blocks, each with pieces of text marked bold, italic, link and so on. It's data, never the page's HTML, and it's shown by creating elements one by one, so nothing from a page can run in the library. Capture looks at how the text is drawn rather than at its tags, so bold made with CSS counts. Links are kept only if they're `http`, `https` or `mailto`. If the words don't match the plain text, the formatting is dropped. The same check runs on imported backups.

**Images.** A saved image is a highlight with an `image` field (address and size) instead of a quote. Its text is the picture's alt text or caption, and its position is where it sits in the page text, so it's listed in reading order. The picture itself is kept apart, in IndexedDB under the highlight's id, because the library and popup read all of `chrome.storage.local` at once. The content script fetches the file the way the page did, and keeps it as it is; files over 3 MB become a WebP of at most 2000 pixels, and SVGs, which can hold scripts, are drawn to a picture. If the website doesn't allow the fetch (no CORS), `background.js` takes a screenshot of the tab and the picture is cut out of it; that's what `activeTab` is for. On the next visit the picture is found by its address, with or without the `?query`, and by its position if it's there more than once. Pictures with a temporary `blob:` address stay in the library but can't be found on the page again. After a highlight is deleted, its picture is removed once Undo is gone.

**Screenshots.** A screenshot is a saved image with an `area` (position and size) and no address. There may be no element to find it by, so its place is measured from some text inside it, or else the nearest text above or below, skipping text that stays put while scrolling. That text is saved as the usual quote, found again like a highlight, and the place follows from it, also when the page has changed above it. Without any text nearby, it's measured from the corner of the page. While you drag, mouse and key events are caught before the page sees them. The picture is a PNG, which keeps text sharp, or a WebP when that would be over 1 MB. If a chart, table or picture fills most of it, its caption or description becomes the text.

**Restoring.** On load the extension searches the page text for each quote and picks the occurrence whose surrounding context matches best, using the old offset only to break ties. This still works when text is added or removed elsewhere on the page. A short quote (under 10 characters) whose context is gone is not restored, since it would likely land on the wrong word. Highlights that can't be found are kept and shown greyed out in the popup.

**Dynamic pages.** A `MutationObserver` retries unfound highlights while content loads (quickly for 10 seconds, then at most every 3 seconds), puts highlights back if the page re-renders and drops them, and notices single-page-app URL changes.

**Reader mode.** Nothing is copied: the page's own style sheets are switched off, `content/reader.css` lays out the article, and everything around it is hidden with attributes (`data-hl-r`). The page text stays the same, so anchors and marks work in both views and highlights belong to the page. The article is the smallest element that holds nearly all of the page's running text, not counting menus, ads, comments and lists of links. Something in it that you highlighted is never hidden. Closing removes the attributes and switches the style sheets back on. It follows pages that add styles, ads or a whole new article while it's open, and closes when a single-page app moves on.

**Editable text.** A `<mark>` inside an editor could end up in what the user is writing, and many editors remove it. There, highlights are painted with the CSS Custom Highlight API instead: live `Range`s plus a `::highlight()` rule each, so the text itself is never touched. When editing moves a range off its words, the highlight is found again by its quote and repainted. `marker.js` picks the method for each piece of text.

**Live sync.** The library edits storage directly. Each open tab listens for changes to its own page key, re-reads storage once its own pending writes have landed, and adds, removes or recolors marks to match. The same mechanism keeps two tabs of the same page in step.

**Flashcards.** The schedule is a simplified SM-2, in `library/data.js`. A card stores the day it's due, its interval in days and an ease (2.5 to start, from 1.3 to 3). *Knew it* multiplies the interval by the ease, *Hard* by 1.2, and *Forgot* sets it back to one day; each answer also nudges the ease. Days are local calendar days, so a card is due all day, whatever time you last saw it.

**Export.** `HL.data.toHtml` makes one self-contained page: escaped text, no scripts and nothing loaded from the internet. Saved images are embedded in it. *Export web page* saves it as a file. *Export PDF* shows the same page in `library/print.html` and calls Chrome's print window, so there is no PDF library to ship, and every language and link works. The library passes on which highlights to show through `chrome.storage.session` (memory only).

**Progress.** The streak, daily goal and last-7-days chart are worked out from the dates the highlights already keep. Nothing about page visits or time spent is recorded.

## Development

### Install unpacked

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick this folder (`highlight`).
4. Reload any tabs that were already open.

The unpacked copy has its own ID and its own storage, so it doesn't see the highlights you made with the store version. Turn one of them off while you use the other, or both will run on every page.

When adding a keyboard command, check in a real Chrome that its suggested key gets assigned: Chrome silently skips keys it uses itself (Alt+Shift+N is one).

There is no build step: edit a file, then click the reload icon on the extension's card in `chrome://extensions` and reload the page.

### Tests and previews

The `test/` folder runs the extension code on plain pages. Serve the project folder first:

```bash
python -m http.server 8000
```

- `http://localhost:8000/test/harness.html` — automated checks of anchoring, marking and the library's data functions. The page title shows `PASS n/n` or `FAIL k/n`.
- `http://localhost:8000/test/test-page.html` — a manual test page (formatting, lists, tables, inputs, editable text, late-loading text, SPA navigation). Use it with the installed extension.
- `http://localhost:8000/test/test-page.html?stub` — the same page running the content scripts directly with a fake `chrome.*` API (`test/chrome-stub.js`, storage in `localStorage`; `test/load-extension.js` loads the scripts listed in `manifest.json`), so it works without installing the extension. Don't use `?stub` while the extension is installed, or both copies will run.
- `http://localhost:8000/test/preview.html?ui=popup|panel|tab|welcome|guide|print` — the popup, the library or another extension page next to the stubbed test page. Add `&seed` to fill storage with a few sample pages. The comment at the top of `preview.html` lists the other options (another page, panel on the right, starting view and search).
- `node test/reader-e2e.mjs` — reader mode in a real headless Chrome, on pages made for its difficult cases. Needs only Chrome and Node 22+.
- `node test/welcome-e2e.mjs` — the welcome page in a real headless Chrome, from the first install to the last step. Needs only Chrome and Node 22+, and never opens the website.
- `node test/sync-e2e.mjs` — website sync from end to end: a temporary copy of the extension in a real headless Chrome, with the Highlight website and `quanta-service` from the `dailyLife` repo. The comment at the top lists what it needs. It uses its own database and Chrome profile, and removes both.

## Publishing

Everything for the Chrome Web Store is in `store/` and `docs/`:

| File | Use |
| --- | --- |
| `store/listing.md` | Copy-ready text for every dashboard field (description, privacy practices, permission justifications) and a pre-submit checklist |
| `store/package.ps1` | Builds `dist/highlight-<version>.zip` with only the extension files; checks that every file `manifest.json` references is included |
| `store/screenshots/*.png` | Five 1280×800 store screenshots |
| `store/screenshots/capture.ps1` | Re-captures the screenshots with headless Chrome (needs the test server running) |
| `store/video/record.mjs` | Records the one-minute promo video, `dist/highlight-promo.mp4`. It runs the real extension in `store/video/promo.html`, which holds the storyboard in `promo.js`. Needs the test server, Node 22+ and ffmpeg. The published copy is [on YouTube](https://youtu.be/_cOnm1jZRQc). |
| `store/make-icons.ps1` | Redraws `icons/` (the 128 px icon has the store's 16 px padding) |
| `docs/privacy-policy.html` | The privacy policy. GitHub Pages publishes `docs/` from `main`, so pushing a change updates [the live page](https://preveengit.github.io/Highlight-and-Notes-Chrome-Extension/privacy-policy.html). |

To build the upload, in PowerShell from the project folder:

```powershell
.\store\package.ps1
```

`store/extension-key.pem` fixes the unpacked copy's ID. It's private: git ignores it, and it must never be committed or shared.

## Not yet

Highlights inside iframes or shadow DOM, and automatic keyword highlighting.

## Feedback

Found a bug or have an idea? Use **Suggest a feature** in the popup's settings, the library's **⋮** menu or the guide. It opens [a page on the website](https://highlight.preveenchandran.in/suggest) that needs no account; `quanta-service` saves what's sent and emails it. When the extension is removed, Chrome opens [a page that asks why](https://highlight.preveenchandran.in/goodbye), sent the same way. Or [open an issue](https://github.com/PreveenGit/Highlight-and-Notes-Chrome-Extension/issues).
