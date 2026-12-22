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
• Click a highlight to recolor it, copy it with its formatting, or remove it.
• Highlights come back automatically when you return to the page, even if the page has changed a little.
• Works in what you're writing too: email drafts, documents and ChatGPT, without changing your text. Prefer no toolbar while you write? There's a setting for that.
• Just reading? Switch highlighting off from the toolbar icon, and back on when you want it. Your saved highlights stay put.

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
• Search highlight text, notes, topics, page titles and sites. Filter by color, topic, website or date. Sort by date, site or number of highlights.
• Browse page by page, as a timeline, or as your To learn list and flashcards.
• Keep it as simple as you like: choose which details to show, such as notes, topics, dates or website names.
• Click any highlight to jump straight to it on its page.
• Recolor or delete from the library, with undo. Open tabs update instantly.

EXPORT, IMPORT AND BACK UP
Your highlights are yours: take them anywhere, and don't lose them when you change computers.
• Export highlights with their formatting, notes, topics, bookmarks and Learn more items as a PDF, as a web page, or as Markdown ready for Obsidian and Notion.
• Export only what you need: search or filter first, for example one website, one topic or the last 7 days.
• Save everything to one JSON backup file and import it on another computer or after reinstalling. Importing skips anything you already have, so nothing is duplicated.

PRIVATE BY DESIGN
Read freely: no account needed, and nothing leaves your computer.
• Your highlights stay on your computer, in Chrome's local storage.
• No servers, no tracking, no ads.

NEW HERE?
A built-in guide (the "?" in the toolbar popup) walks you through every feature, lists your shortcuts, and has a practice area where you can try everything without saving anything.

Works on most web pages. Chrome doesn't allow extensions on chrome:// pages, the Chrome Web Store or the built-in PDF viewer. Plain text boxes and Google Docs aren't supported.
```

**Category:** Productivity (subcategory: Tools, if asked)

**Language:** English

**Store icon:** `icons/icon128.png` (128×128, 96×96 artwork with transparent padding)

**Screenshots** (in this order)

| File | Shows |
| --- | --- |
| `store/screenshots/1-highlight.png` | An article with highlights, note badges, a "?" (learn more) and a bookmarked line with its "Resume" tag; the toolbar over a selection shows the note, topics, bookmark and learn-more buttons |
| `store/screenshots/2-side-panel.png` | The side panel listing the page's highlights with notes, topics, a Learn more item and the bookmark, under the topics filter |
| `store/screenshots/3-bookmark.png` | The toolbar popup with the on/off switch, the streak and today's goal, the Continue reading card and the page's highlights with their topics, next to the bookmarked line and its "Resume" tag |
| `store/screenshots/4-to-learn.png` | The library's To learn tab: progress, the To learn / Learned switch, and passages to learn with their questions and topics, from several sites |
| `store/screenshots/5-progress.png` | The full-tab library's Timeline: the progress card (streak, daily goal, last 7 days, this week against last) above the topics filter and highlights with topics |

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

> Highlight text on web pages, with optional notes, a bookmark per page and "learn more" marks; keep them on the user's device, and let the user browse, search and manage them in a library.

**Permission justifications**

| Permission | Justification |
| --- | --- |
| `storage` | Saves the user's highlights, the notes and topics they add to them, and their settings in Chrome's local storage on their device. |
| `unlimitedStorage` | Lets large highlight libraries and imported backups exceed the default local storage quota. Data stays on the device. |
| `sidePanel` | Shows the highlight library in Chrome's side panel next to the page the user is reading. |
| `favicon` | Shows each page's icon next to its highlights in the library, using Chrome's local favicon cache. |
| Host permission (content script on `<all_urls>`) | The user can highlight text on any page they read, so the content script must run on all pages to draw highlights when text is selected and to restore saved highlights when a page is revisited. It only reads page text locally to find the highlighted passages; nothing is sent anywhere. |

**Remote code:** No, I am not using remote code. (All scripts are packaged in the extension.)

**Data usage — what user data do you collect?** The store counts data the extension stores locally as "handling" user data, even when it never leaves the device. Tick:

- [x] **Website content** — the highlighted text (also in drafts the user is writing, if they highlight there) with its formatting and the addresses of links in it, and a few characters around it, plus any note, topics, Learn more question or "what I learned" text the user writes on a highlight, and when a learned passage is next due for review.
- [x] **Web history** — the URL and title of pages where the user made a highlight, and when.

Leave everything else unticked (no personally identifiable, health, financial, authentication, communications, location or user activity data). Notes and topics are text the user chooses to save next to a highlight, not keystroke logging, so they don't make it "user activity"; they're disclosed under website content and in the privacy policy. The streak and daily goal are calculated on the device from the highlights' own dates; nothing about page visits or time spent is recorded.

**Certifications** — tick all three:

- [x] I do not sell or transfer user data to third parties, outside of the approved use cases.
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** `https://preveengit.github.io/Highlight-and-Notes-Chrome-Extension/privacy-policy.html`

GitHub Pages publishes `docs/` from the `main` branch of `PreveenGit/Highlight-and-Notes-Chrome-Extension` (**Settings → Pages → Deploy from a branch → `main` / `docs`**), so pushing a change to `docs/privacy-policy.html` updates the page.

## Distribution tab

- **Payments:** Free
- **Visibility:** Public (or Unlisted to share by link first)
- **Regions:** All regions

## Test instructions tab (optional)

> No account or setup is needed. Open any article, select a sentence, and click a color in the toolbar that appears (or press Alt+Shift+H). Click the highlight to recolor or delete it. Reload the page: the highlight is restored. In the toolbar, the speech-bubble button adds a note (selecting text and pressing Alt+Shift+M does too), the bookmark button bookmarks the line (the toolbar icon's popup then shows Continue reading), and the graduation-cap button marks a passage to learn more and asks for a question. The switch at the top of the popup turns highlighting off and on for every page; saved highlights stay visible. In the popup, the "+" after the colors adds a custom color by code or picker. Press Alt+Shift+L (or the side-panel button in the popup) to open the library; the To learn tab lists passages marked to learn more with their questions; Got it moves one to the Learned list, where you can add what you learned. If it has a question, it is due as a flashcard the next day under Review in the same tab; to try it right away, open Review and click Practice now. Click a highlight on the page, then the tag button, to add topics (press Enter to save); in the library, click a topic to filter by it. The button beside the search filters by website and date. The ⋮ menu exports the highlights shown: Export PDF opens a tab with Chrome's print window (choose Save as PDF), and the web page and Markdown exports download a file. Choose what to show, in the same menu, hides details such as notes or dates in the library. The library's Timeline starts with a progress card (streak, daily goal, last 7 days), and the popup shows the streak at the top; the daily goal is in the popup's Settings. Highlighting also works in editable text such as an email draft; the setting "Show it while writing too" turns the toolbar off there.
