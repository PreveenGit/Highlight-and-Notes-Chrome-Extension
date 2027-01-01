# Chrome Web Store submission

Copy-ready text for the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). Fields are listed in the order the dashboard shows them.

## Before you submit

- [x] Final name: **Highlight & Library** (`name` in `manifest.json`, which the store listing uses). The short name, **Highlight**, shows where space is tight and is what the popup, guide and promo images say.
- [x] Contact email set in `docs/privacy-policy.html`; the page is published with GitHub Pages (see "Privacy policy URL" below).
- [ ] Bump `version` in `manifest.json` if this isn't the first upload (not `manifest_version`, which stays `3`: the only value Chrome supports), then run `.\store\package.ps1` and upload `dist/highlight-<version>.zip`. The script leaves the manifest's `key` out of the zip: that key only fixes the ID of the unpacked copy (`liacochebilhgigkfdjfacplcgpiohdf`), and the store gives the item its own ID. Keep `store/extension-key.pem` private and out of git.
- [ ] Have the screenshots from `store/screenshots/` (1280×800) and the promo tiles from `store/tiles/` ready.

---

## Package

Upload `dist/highlight-<version>.zip` built by `store/package.ps1`.

## Store listing tab

**Summary** (from `manifest.json`, max 132 characters)

> Highlight text on any page, add notes, bookmark your place and mark what to learn later. Everything comes back when you return.

**Description**

```text
Read the web the way you read a good book: highlight what matters, write notes in the margin, keep your place, and come back to what you didn't understand yet. Everything is saved per page and comes back when you return.

HIGHLIGHT AS YOU READ
Find the important parts again in seconds, instead of rereading the whole page.
• Select text and pick a color from the small toolbar, or press Alt+Shift+H. Use the colors to tell ideas, quotes and to-dos apart.
• Make the palette yours: add up to five colors of your own from the toolbar icon or the library, by color code (like #C4B5FD) or with the color picker.
• Formatting stays: bold, italics, links, lists, headings, quotes and code look the same in your library as on the page.
• Save pictures too: right-click a chart, diagram or photo and choose Save image to Highlight. Give it a color, a note, topics or a question, like any highlight.
• Take a screenshot of any part of a page: press Alt+Shift+S and drag. Handy for charts, tables, slides and maps. It's kept with your highlights, and one click takes you back to that place on the page.
• Click a highlight to recolor it, copy it with its formatting, or remove it.
• Highlights come back automatically when you return to the page, even if the page has changed a little.
• Works in what you're writing too: email drafts, documents and ChatGPT, without changing your text. Prefer no toolbar while you write? There's a setting for that.
• Just reading? Switch highlighting off from the toolbar icon, and back on when you want it. Your saved highlights stay put.

READ WITHOUT DISTRACTIONS
Reader mode shows only the article: no ads, menus or pop-ups.
• Click the toolbar icon, then Reader mode. Press Esc to go back to the page.
• Highlight, write notes and bookmark your place while you read. Everything is there on the normal page too.
• Choose the text size, a book or plain font, and light, sepia or dark colors.

ADD NOTES
Remember why a passage mattered: your own thoughts stay right next to the text.
• Select text and press Alt+Shift+M to highlight it and write your note in one go.
• Add a note to any highlight, right on the page. A small badge marks highlights with notes; hover to read the note.
• Add or edit notes on the page or right in the library. Search finds words in your notes, and exports include them.

BOOKMARK YOUR PLACE
Stop hunting for where you left off in long articles, docs and tutorials.
• Select a line and click the bookmark button. A "Resume" tag marks the line, and each page keeps one bookmark.
• When you come back, click the toolbar icon, then Continue reading: the page scrolls straight to that line and greets you with "You left off here".

LEARN MORE LATER
Turn the parts you don't understand yet into a study list, and watch it shrink as you learn.
• Click the Learn more button (graduation cap) on a passage, on the page or in the library, and write down your question. Questions are kept apart from your notes.
• A "?" badge marks the passage on the page, and the To learn tab in the library collects these passages from every page, question first.
• Click Got it once you understand: the passage moves to your Learned list with the date, and you can write down what you learned.
• A progress bar shows how much you've learned. Change your mind? Learn again puts it back on the list.

REMEMBER IT WITH FLASHCARDS
Understanding something once isn't the same as remembering it. Learned passages come back until they stick.
• A learned passage with a question becomes a flashcard: the question first, then the passage and what you learned.
• Say how well you remembered: Forgot, Hard or Knew it. Cards you know stay away longer, from 3 days up to a year (spaced repetition). Cards you forget come back the next day.
• Click the toolbar icon to see how many cards are waiting. Review them all, or just one topic, with the mouse or the keyboard.

TOPICS
Group what you read by subject, across every site.
• Tag a highlight with topics like biology or memory, right on the page or in the library. Topics you've used before are one click away.
• Click a topic to see only those highlights, from every page. Search #memory to find a topic, and export just one topic.

PROGRESS AND STREAKS
Build a reading habit you can see.
• Set a daily goal (or turn it off) and watch today's ring fill as you highlight and learn.
• Keep a streak going: every day you make a highlight or learn a passage counts.
• The Timeline shows your last 7 days and this week compared with last week. It's all worked out on your computer from dates Highlight already keeps.

ONE LIBRARY FOR EVERYTHING
All your reading in one place, not scattered across tabs and bookmarks.
• See every highlight from every page in Chrome's side panel (Alt+Shift+L) or in a full tab.
• Search highlight text, notes, topics, page titles and sites. Filter by color, topic, website or date, or show only images. Sort by date, site or number of highlights.
• Browse page by page, as a timeline, or as your To learn list and flashcards.
• Keep it as simple as you like: choose which details to show, such as notes, topics, dates or website names.
• Click any highlight to jump straight to it on its page.
• Recolor or delete from the library, with undo. Open tabs update instantly.

EXPORT, IMPORT AND BACK UP
Your highlights are yours: take them anywhere, and don't lose them when you change computers.
• Export highlights with their formatting, notes, topics, bookmarks and Learn more items as a PDF, as a web page, or as Markdown ready for Obsidian and Notion. PDFs and web pages include your images and screenshots.
• Export only what you need: search or filter first, for example one website, one topic or the last 7 days.
• Save everything to one JSON backup file and import it on another computer or after reinstalling. Importing skips anything you already have, so nothing is duplicated.

SEE YOUR LIBRARY ON ANY DEVICE (OPTIONAL)
Turn on sync to have the same highlights in every Chrome you use, and on your phone.
• Connect a free account in the popup's Settings, then sign in at highlight.preveenchandran.in to browse, search, edit and export what you saved, and review your flashcards.
• Sync goes both ways: changes you make on the website or in another synced browser show up in this one.
• You see how much would be uploaded before anything is sent. Images and screenshots are a separate choice.
• Disconnect or delete your synced data at any time.

PRIVATE BY DEFAULT
Your highlights stay on your computer unless you turn on sync.
• No account needed to use Highlight. Everything is kept in Chrome's local storage.
• If you turn on sync, your highlights are stored on the website's servers. They're sent over a secure connection, but they aren't end-to-end encrypted.
• No tracking, no ads, and your data is never sold.

NEW HERE?
A one-minute welcome gets you started: make your first highlight, pin the button and choose where your highlights live. A built-in guide (the "?" in the toolbar popup) covers every feature, lists your shortcuts, and has a practice area where you can try everything without saving anything.

GOT AN IDEA?
"Suggest a feature" in the popup's settings takes you to a page where you can write to the developer. No account needed.

Works on most web pages. Chrome doesn't allow extensions on chrome:// pages, the Chrome Web Store or the built-in PDF viewer. Plain text boxes and Google Docs aren't supported.
```

**Category:** Productivity (subcategory: Tools, if asked)

**Language:** English

**Store icon:** `icons/icon128.png` (128×128, 96×96 artwork with transparent padding)

**Screenshots** (in this order)

| File | Shows |
| --- | --- |
| `store/screenshots/1-highlight.png` | An article with highlights, note badges, a "?" (learn more) and a bookmarked line with its "Resume" tag; the toolbar over a selection shows the note, topics, bookmark and learn-more buttons |
| `store/screenshots/2-side-panel.png` | The side panel listing the page's highlights in their colors, with notes, topics, a passage to learn and the bookmark, under the search, the views and the page's title and color strip |
| `store/screenshots/3-bookmark.png` | The toolbar popup with the on/off switch, the streak and today's goal, the flashcards waiting for review, the Continue reading card and the page's highlights with their topics, next to the bookmarked line and its "Resume" tag |
| `store/screenshots/4-to-learn.png` | The full-tab library's To learn view, with the views, filters and topics beside it: progress, the To learn / Learned / Review switch with the flashcards due, and passages to learn with their questions and topics, from several sites |
| `store/screenshots/5-progress.png` | The full-tab library's Timeline: the progress card (streak, daily goal, last 7 days, this week against last) above the highlights, with the views, filters and topics beside them |

**Promo tiles** (24-bit PNG, no transparency)

| Field | File | Shows |
| --- | --- | --- |
| Small promo tile (440×280) | `store/tiles/small-tile.png` | The icon, the name and "Read the web the way you read a good book." |
| Marquee promo tile (1400×560, optional) | `store/tiles/marquee.png` | The same, with the feature chips, next to an article with highlights, a note with topics and the streak |

The store shows the small tile on its home page, category pages and collections; the marquee only if Google features the extension. Both are drawn by `store/tiles/tiles.html` in the promo video's look. After changing it, serve the project folder and run `.\store\screenshots\capture.ps1 -Only tiles`.

**Promo video** (optional; the store takes a YouTube link)

`dist/highlight-promo.mp4`: about a minute, 1920×1080, no sound. It shows highlighting, a note, a Learn more question, a bookmark and Continue reading (with the popup's streak), then the side panel library (To learn, Learned, search and export). Upload it to YouTube as Public or Unlisted. YouTube Studio's Audio Library has free music if you want some. Then paste the link into **Store listing → Global promo video**.

To make it again after changing the extension, serve the project folder (`python -m http.server 8000`), then run `node store/video/record.mjs`. This needs Node 22+ and ffmpeg. The video runs the real extension code inside `store/video/promo.html`, with the timeline in `store/video/promo.js`.

## Privacy practices tab

**Single purpose**

> Highlight text and save images and screenshots on web pages, with optional notes, a bookmark per page and "learn more" marks, and let the user browse, search and manage them in a library: on their device and, if they choose to connect an account, on the extension's own website. An optional reader mode shows only the article, so it's easier to read and highlight.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's highlights, the notes and topics they add to them, and their settings in Chrome's local storage on their device. If the user turns on website sync, also the key for it and a record of what was synced. |
| `unlimitedStorage` | Lets large highlight libraries and imported backups exceed the default local storage quota. |
| `sidePanel` | Shows the highlight library in Chrome's side panel next to the page the user is reading. |
| `contextMenus` | Adds "Save image to Highlight" to the menu when the user right-clicks a picture on a web page, and "Save a screenshot to Highlight…" when they right-click elsewhere on it. |
| `activeTab` | Used only when the user asks for it, in two cases. They choose to save a screenshot (shortcut, right-click menu or popup button) and select a part of the page. Or they choose "Save image to Highlight" and the website doesn't allow the picture file to be read. The extension takes a screenshot of the visible tab, keeps only the selected part or that picture, and discards the rest. |
| `favicon` | Shows each page's icon next to its highlights in the library, using Chrome's local favicon cache. |
| Host permission (content script on `<all_urls>`) | The user can highlight text on any page they read, so the content script must run on all pages to draw highlights when text is selected and to restore saved highlights when a page is revisited. It only reads page text locally to find the highlighted passages and, when the user opens reader mode, the article to show on its own, and a picture only when the user chooses to save it. The content script sends nothing over the network. Only if the user connects an account and clicks Start sync does the extension's service worker sync the highlights they saved with highlight.preveenchandran.in, in both directions; page content they didn't highlight is never sent. |

**Remote code:** No, I am not using remote code. (All scripts are packaged in the extension.)

**Data usage — what user data do you collect?** The store counts data the extension stores locally as "handling" user data, even when it never leaves the device. Since 1.20.0 the first two also leave it, if the user turns on website sync. Tick:

- [x] **Website content** — the highlighted text (also in drafts the user is writing, if they highlight there) with its formatting and the addresses of links in it, and a few characters around it, plus any note, topics, Learn more question or "what I learned" text the user writes on a highlight, and when a learned passage is next due for review. Also a copy of each image the user chooses to save, with its address and its description or caption, and each screenshot the user takes of a part of a page, with its place on the page.
- [x] **Web history** — the URL and title of pages where the user made a highlight, and when.
- [x] **Personally identifiable information** (new in 1.20.0) — with website sync on, the email address of the account the user connected, to show which account it is.
- [x] **Authentication information** (new in 1.20.0) — with website sync on, the key that lets this browser sync. The extension never sees the account's password.

Leave everything else unticked (no health, financial, communications, location or user activity data). Notes and topics are text the user chooses to save next to a highlight, not keystroke logging, so they don't make it "user activity"; they're disclosed under website content and in the privacy policy. The streak and daily goal are calculated on the device from the highlights' own dates; nothing about page visits or time spent is recorded.

**Certifications** — tick all three:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases.
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** `https://preveengit.github.io/Highlight-and-Notes-Chrome-Extension/privacy-policy.html`

GitHub Pages publishes `docs/` from the `main` branch of `PreveenGit/Highlight-and-Notes-Chrome-Extension` (**Settings → Pages → Deploy from a branch → `main` / `docs`**), so pushing a change to `docs/privacy-policy.html` updates the page. Reviewers read it, so publish a change before submitting the version that needs it, with that day as its effective date.

## Distribution tab

- **Payments:** Free
- **Visibility:** Public (or Unlisted to share by link first)
- **Regions:** All regions

## Test instructions tab (optional)

The dashboard takes at most 500 characters here. Leave the username and password empty.

```text
No account needed (sync is optional). On an article, select a sentence and click a color (or Alt+Shift+H). Click the highlight to recolor it or add a note, topics, a bookmark or a question. Popup > Reader mode shows only the article; Esc closes it. Right-click a picture > Save image to Highlight. Alt+Shift+S, then drag: a screenshot. Reload restores all. Alt+Shift+L opens the library: search, filters, To learn. Got it on a question makes a flashcard (Review > Practice now). The ⋮ menu exports.
```
