// Pure data functions for the library: no DOM and no chrome.* calls, so the
// test harness can exercise them directly. Depends on shared/common.js and shared/rich.js.
(() => {
  const HL = globalThis.HL;
  const BACKUP_FORMAT = 'highlight-backup';
  // 2: Learn more has its own question (1 kept it in the note)
  // 3: saved images. Only used when there are some, so other backups still open in older
  //    versions of the extension.
  const BACKUP_VERSION = 3;

  // chrome.storage.local.get(null) output -> list of pages:
  // { key, url, title, site, highlights, firstAt, lastAt }
  function toPages(items) {
    const pages = [];
    for (const [key, value] of Object.entries(items || {})) {
      if (!key.startsWith(HL.PAGE_KEY_PREFIX)) continue;
      if (!value || !Array.isArray(value.highlights) || !value.highlights.length) continue;
      const url = value.url || key.slice(HL.PAGE_KEY_PREFIX.length);
      const times = value.highlights.map((h) => h.createdAt || 0);
      pages.push({
        key,
        url,
        title: value.title || url,
        site: siteOf(url),
        highlights: value.highlights,
        firstAt: Math.min(...times),
        lastAt: Math.max(...times)
      });
    }
    return pages;
  }

  function siteOf(url) {
    try {
      const { hostname, protocol } = new URL(url);
      return hostname.replace(/^www\./, '') || (protocol === 'file:' ? 'Local file' : url);
    } catch {
      return url;
    }
  }

  const PAGE_SORTS = {
    newest: (a, b) => b.lastAt - a.lastAt,
    oldest: (a, b) => a.firstAt - b.firstAt,
    site: (a, b) => a.site.localeCompare(b.site) || a.title.localeCompare(b.title),
    most: (a, b) => b.highlights.length - a.highlights.length || b.lastAt - a.lastAt
  };

  // Applies the search and the other filters, then sorts.
  //   query:  every word must appear in the highlight text, its note, question,
  //           what was learned or its topics, or the page title or URL; a word
  //           starting with # matches topics that start with it ("#bio")
  //   colors: color names to keep (empty = all)
  //   tag:    a topic to keep ('' = all)
  //   site:   a website to keep, as in page.site ('' = all)
  //   from, before: times to keep highlights between, from <= time < before (null =
  //           open-ended; see dateRange). The time is when a highlight was made, or
  //           for 'done' when it was learned.
  //   type:   'image' to keep only saved images, 'text' to leave them out ('' = all)
  //   sort:   newest | oldest | site | most
  //   learn:  'open' to keep only highlights to learn, 'done' only learned ones
  //           (true means 'open')
  // Returns { pages, timeline, count }. Pages keep only their matching highlights,
  // in page order; the timeline is every match, newest first (or oldest first).
  // For 'done' the timeline is ordered by when each was learned.
  function filterAndSort(pages, { query = '', colors = [], tag = '', site = '', from = null, before = null, type = '', sort = 'newest', learn = false } = {}) {
    const terms = searchTerms(query);
    const colorSet = new Set(colors);
    const want = learn === true ? 'open' : learn;
    const when = (h) => (want === 'done' ? h.learnedAt : h.createdAt);
    const out = [];
    for (const page of pages) {
      if (site && page.site !== site) continue;
      const pageText = `${page.title}\n${page.url}`.toLowerCase();
      const highlights = page.highlights.filter((h) => {
        if (want === 'open' && HL.learnStateOf(h) !== 'learn') return false;
        if (want === 'done' && HL.learnStateOf(h) !== 'learned') return false;
        if (type && type !== (h.image ? 'image' : 'text')) return false;
        // Written so that a highlight without a time is left out.
        if (from !== null && !(when(h) >= from)) return false;
        if (before !== null && !(when(h) < before)) return false;
        // A bookmark has no highlight color, so color filters leave it out.
        if (colorSet.size && (h.bookmark || !colorSet.has(h.color))) return false;
        const tags = HL.tagsOf(h);
        if (tag && !tags.includes(tag)) return false;
        const own = `${h.text || ''}\n${HL.noteOf(h)}\n${HL.questionOf(h)}\n${HL.answerOf(h)}\n${tags.join(' ')}`.toLowerCase();
        return terms.every((t) => {
          if (t.startsWith('#')) {
            const wanted = HL.cleanTag(t);
            return !wanted || tags.some((name) => name.startsWith(wanted));
          }
          return pageText.includes(t) || own.includes(t);
        });
      });
      if (highlights.length) out.push({ ...page, highlights: inPageOrder(highlights) });
    }
    out.sort(PAGE_SORTS[sort] || PAGE_SORTS.newest);
    const timeline = out
      .flatMap((page) => page.highlights.map((highlight) => ({ highlight, page })))
      .sort((a, b) => (sort === 'oldest' ? when(a.highlight) - when(b.highlight) : when(b.highlight) - when(a.highlight)));
    return { pages: out, timeline, count: timeline.length };
  }

  function searchTerms(query) {
    return String(query).toLowerCase().split(/\s+/).filter(Boolean);
  }

  function inPageOrder(highlights) {
    const start = (h) => (h.position ? h.position.start : Infinity);
    return [...highlights].sort((a, b) => start(a) - start(b));
  }

  // Every website with highlights, A to Z: [{ site, count }].
  function sites(pages) {
    const counts = new Map();
    for (const page of pages) counts.set(page.site, (counts.get(page.site) || 0) + page.highlights.length);
    return [...counts].map(([site, count]) => ({ site, count })).sort((a, b) => a.site.localeCompare(b.site));
  }

  // ---- Dates ---------------------------------------------------------------------
  // The date filter: { preset, start, end }. `start` and `end` are the "2026-12-05"
  // values of the date boxes, both included, and only count for 'custom'.
  const DATE_PRESETS = [
    ['', 'Any time'],
    ['today', 'Today'],
    ['week', 'Last 7 days'],
    ['month', 'Last 30 days'],
    ['year', 'This year'],
    ['custom', 'Choose dates…']
  ];

  // Midnight (local time) at the start of the day `days` after `time`'s.
  function dayStart(time, days = 0) {
    const d = new Date(time);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return d.getTime();
  }

  // "2026-12-05" -> the start of that day, local time; null for anything else.
  function parseDay(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    return m ? new Date(+m[1], m[2] - 1, +m[3]).getTime() : null;
  }

  // The date filter as times for filterAndSort: { from, before }, null when open-ended.
  function dateRange({ preset = '', start = '', end = '' } = {}, now = Date.now()) {
    if (preset === 'today') return { from: dayStart(now), before: null };
    if (preset === 'week') return { from: dayStart(now, -6), before: null };
    if (preset === 'month') return { from: dayStart(now, -29), before: null };
    if (preset === 'year') return { from: new Date(new Date(now).getFullYear(), 0, 1).getTime(), before: null };
    if (preset !== 'custom') return { from: null, before: null };
    let first = parseDay(start);
    let last = parseDay(end);
    if (first !== null && last !== null && first > last) [first, last] = [last, first]; // picked the wrong way round
    return { from: first, before: last === null ? null : dayStart(last, 1) };
  }

  function dateText(time) {
    return new Date(time).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  // The filters in words, for the top of an export: ['learned', '#biology',
  // 'example.org', 'last 7 days', 'yellow', '“fox”']. Takes filterAndSort's options,
  // with `date` as the date filter itself.
  function describeFilters({ query = '', colors = [], tag = '', site = '', date = {}, type = '', learn = false } = {}) {
    const { from, before } = dateRange(date);
    const last = before === null ? null : dayStart(before, -1);
    let when = '';
    if (date.preset !== 'custom') when = from === null ? '' : DATE_PRESETS.find(([value]) => value === date.preset)[1].toLowerCase();
    else if (from !== null && last !== null) when = from === last ? dateText(from) : `${dateText(from)} – ${dateText(last)}`;
    else if (from !== null) when = `since ${dateText(from)}`;
    else if (last !== null) when = `until ${dateText(last)}`;
    return [
      learn === 'done' ? 'learned' : learn ? 'to learn' : '',
      type === 'image' ? 'images' : type ? 'text' : '',
      tag && `#${tag}`,
      site,
      when,
      colors.map(HL.colorLabel).join(' or '),
      query.trim() && `“${query.trim()}”`
    ].filter(Boolean);
  }

  // ---- Export --------------------------------------------------------------------

  // Pages -> Markdown, one section per page with each highlight as a quote, then
  // its note, its Learn more question and what was learned, each as a paragraph.
  function toMarkdown(pages) {
    const lines = [];
    // Two trailing spaces keep the text's own line breaks in rendered Markdown.
    const block = (label, text) => {
      if (text) lines.push(`**${label}:** ${text.split(/\r?\n/).map((l) => l.trimEnd()).join('  \n')}`, '');
    };
    for (const page of pages) {
      lines.push(`## [${page.title.replace(/[[\]]/g, '\\$&')}](${page.url.replace(/[ ()]/g, encodeURIComponent)})`, '');
      for (const h of page.highlights) {
        const state = HL.learnStateOf(h);
        const marks = (h.bookmark ? '🔖 ' : '') + (state === 'learn' ? '❓ ' : state === 'learned' ? '✅ ' : '');
        const rich = HL.rich.of(h);
        if (h.image) lines.push(`> ${marks}${imageMarkdown(h)}`, '');
        else if (rich) {
          const quote = HL.rich.toMarkdown(rich);
          // A list, quote or code block has to start its own line.
          if (marks && !['p', 'h'].includes(rich[0].type)) quote.unshift(marks.trim(), '');
          else quote[0] = marks + quote[0];
          lines.push(...quote.map((line) => (line ? `> ${line}` : '>')), '');
        } else lines.push(`> ${marks}${String(h.text).replace(/\s+/g, ' ').trim()}`, '');
        block('Note', HL.noteOf(h));
        if (state !== 'none') block('Question', HL.questionOf(h));
        if (state === 'learned') block('Learned', HL.answerOf(h));
        block('Topics', HL.tagsOf(h).map((t) => '#' + t).join(' '));
      }
    }
    return lines.join('\n').trim() + '\n';
  }

  // A saved image in Markdown: a link to the picture where it was found, since a text file
  // can't hold the copy. An image without an address is named in words.
  function imageMarkdown(h) {
    const text = String(h.text || 'Image').replace(/\s+/g, ' ').trim().replace(/[\\[\]*_`<]/g, '\\$&');
    const name = HL.imageName(h);
    const src = /^https?:/i.test(h.image.src) ? h.image.src.replace(/[ ()<>]/g, (c) => `%${c.charCodeAt(0).toString(16)}`) : '';
    return src ? `![${text}](${src})` : `*${h.text ? `${name}: ${text}` : name}*`;
  }

  // The look of an exported page. It has to stand on its own: the file is opened
  // without the extension, and it loads nothing from the internet.
  const EXPORT_CSS = `
:root { color-scheme: light; --bg: #fff; --fg: #202124; --muted: #5f6368; --line: #dadce0; --link: #1a73e8; }
@media screen and (prefers-color-scheme: dark) {
  :root { color-scheme: dark; --bg: #202124; --fg: #e8eaed; --muted: #9aa0a6; --line: #3c4043; --link: #8ab4f8; }
}
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.6 system-ui, -apple-system, 'Segoe UI', sans-serif; }
.export { max-width: 720px; margin: 0 auto; padding: 48px 24px 64px; overflow-wrap: anywhere; }
.export h1 { margin: 0; font-size: 30px; line-height: 1.25; letter-spacing: -0.01em; }
.export h2 { margin: 0; font-size: 20px; line-height: 1.35; }
.export h2 a { color: inherit; text-decoration: none; }
.export h2 a:hover { text-decoration: underline; }
.export p { margin: 0; }
.export .about { margin-top: 6px; color: var(--muted); font-size: 14px; }
.export .page { margin-top: 40px; padding-top: 24px; border-top: 1px solid var(--line); }
.export .url { margin-top: 2px; color: var(--muted); font-size: 13px; }
.export .highlight { margin-top: 20px; padding-left: 16px; border-left: 4px solid var(--color); }
.export blockquote { margin: 0; }
.export ul, .export ol { margin: 0; padding-left: 24px; }
.export blockquote blockquote { padding-left: 12px; border-left: 2px solid var(--line); }
.export blockquote a { color: var(--link); }
.export code, .export pre { font: 0.9em/1.5 ui-monospace, Consolas, Menlo, monospace; }
.export pre { margin: 0; padding: 8px 12px; border: 1px solid var(--line); border-radius: 6px; white-space: pre-wrap; }
.export blockquote > * + *, .export li > p, .export li > pre { margin-top: 8px; }
.export .picture { display: block; max-width: 100%; height: auto; border-radius: 6px; }
.export .caption { color: var(--muted); font-size: 14px; }
.export .field { margin-top: 6px; font-size: 14.5px; white-space: pre-wrap; }
.export .field b { font-weight: 600; }
.export .meta { margin-top: 4px; color: var(--muted); font-size: 12.5px; }
@media print {
  body { font-size: 11pt; }
  .export { max-width: none; padding: 0; }
  .export h1 { font-size: 20pt; }
  .export h2 { font-size: 14pt; }
  .export .page { margin-top: 24pt; padding-top: 14pt; }
  .export .highlight { margin-top: 12pt; break-inside: avoid; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  .export .page-head { break-inside: avoid; break-after: avoid; }
  .export .picture { width: auto; max-height: 130mm; }
  .export .field, .export .caption { font-size: 10pt; }
  .export .about { font-size: 9.5pt; }
  .export .url, .export .meta { font-size: 8.5pt; }
}
@page {
  margin: 18mm 16mm;
  /* Page numbers, in place of the address Chrome would print there. */
  @bottom-center { content: counter(page) ' / ' counter(pages); font: 8.5pt system-ui, sans-serif; color: #5f6368; }
}
`;

  const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);
  }

  // Pages -> a complete HTML document: the exported web page, and what the PDF export
  // prints (library/print.js). `filters` is what describeFilters returns, and `pictures`
  // the saved images, as data: addresses by highlight id (HL.pictures.dataUrlsOf).
  // Every text and address comes from web pages or a backup file, so all of it is
  // escaped, and only ordinary addresses become links.
  function toHtml(pages, { filters = [], pictures = {}, now = Date.now() } = {}) {
    const field = (label, text) => (text ? `<p class="field" dir="auto"><b>${label}:</b> ${escapeHtml(text)}</p>` : '');
    const imageHtml = (h) => {
      const { width, height } = h.image;
      if (!pictures[h.id]) return `<p class="caption">${escapeHtml(h.text ? `${HL.imageName(h)}: ${h.text}` : HL.imageName(h))}</p>`;
      const size = width && height ? ` width="${width}" height="${height}"` : '';
      return `<img class="picture" src="${escapeHtml(pictures[h.id])}" alt="${escapeHtml(HL.labelOf(h))}"${size}>${h.text ? `<p class="caption">${escapeHtml(h.text)}</p>` : ''}`;
    };
    const one = (h) => {
      const state = HL.learnStateOf(h);
      const meta = [
        h.bookmark ? 'Bookmark' : '',
        h.createdAt ? dateText(h.createdAt) : '',
        state === 'learn' ? 'To learn' : state === 'learned' ? `Learned ${dateText(h.learnedAt)}` : '',
        HL.tagsOf(h).map((t) => '#' + t).join(' ')
      ].filter(Boolean);
      const rich = HL.rich.of(h);
      return [
        `<article class="highlight" style="--color: ${h.bookmark ? 'var(--link)' : HL.colorValue(h.color)}">`,
        `<blockquote dir="auto">${h.image ? imageHtml(h) : rich ? HL.rich.toHtml(rich) : escapeHtml(String(h.text).replace(/\s+/g, ' ').trim())}</blockquote>`,
        field('Note', HL.noteOf(h)),
        state === 'none' ? '' : field('Question', HL.questionOf(h)),
        state === 'learned' ? field('Learned', HL.answerOf(h)) : '',
        meta.length ? `<p class="meta">${escapeHtml(meta.join(' · '))}</p>` : '',
        '</article>'
      ]
        .filter(Boolean)
        .join('\n');
    };
    const sections = pages.map((page) => {
      const title = escapeHtml(page.title);
      const heading = /^(https?|file):/i.test(page.url) ? `<a href="${escapeHtml(page.url)}">${title}</a>` : title;
      return [
        '<section class="page">',
        `<div class="page-head"><h2 dir="auto">${heading}</h2>`,
        `<p class="url">${escapeHtml(page.url)}</p></div>`,
        ...page.highlights.map(one),
        '</section>'
      ].join('\n');
    });
    const count = pages.reduce((n, p) => n + p.highlights.length, 0);
    const about = `${count} highlight${count === 1 ? '' : 's'} on ${pages.length} page${pages.length === 1 ? '' : 's'} · Exported ${dateText(now)}`;
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Highlights</title>
<style>${EXPORT_CSS}</style>
</head>
<body>
<main class="export">
<header>
<h1>Highlights</h1>
<p class="about">${escapeHtml(about)}</p>
${filters.length ? `<p class="about">Only: ${escapeHtml(filters.join(' · '))}</p>\n` : ''}</header>
${sections.join('\n')}
</main>
</body>
</html>
`;
  }

  // Every topic in use, most used first: [{ tag, count }].
  function topics(pages) {
    const counts = new Map();
    for (const page of pages) {
      for (const h of page.highlights) for (const tag of HL.tagsOf(h)) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    return [...counts]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }

  // ---- Progress -------------------------------------------------------------------
  // Worked out from the dates already stored: when each highlight was made
  // (createdAt) and when each passage was learned (learnedAt). Days are local
  // calendar days.

  // "2026-12-05" for a time, in local time.
  function dayKey(time) {
    const d = new Date(time);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Noon (safe from daylight-saving shifts) `days` days after `time`'s day.
  function shiftDays(time, days) {
    const d = new Date(time);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return d.getTime();
  }

  // Activity and streaks for the progress views:
  //   today:    { highlights, learned, total, goal, goalMet }
  //   streak:   { current, best, today }: days in a row with at least one highlight
  //             made or passage learned. Today still counts as "on the streak"
  //             until it ends, so `current` runs from yesterday while today is empty.
  //   days:     the last 7 days, oldest first: { key, time, highlights, learned, today }
  //   week:     { highlights, learned, pages } over the last 7 days, and lastWeek
  //             over the 7 days before.
  function progress(pages, { now = Date.now(), goal = 0 } = {}) {
    const byDay = new Map();
    const count = (time, field, pageKey) => {
      if (!Number.isFinite(time) || time <= 0) return;
      const key = dayKey(time);
      let day = byDay.get(key);
      if (!day) byDay.set(key, (day = { highlights: 0, learned: 0, pages: new Set() }));
      day[field]++;
      if (field === 'highlights') day.pages.add(pageKey); // "12 highlights on 4 pages"
    };
    for (const page of pages) {
      for (const h of page.highlights) {
        count(h.createdAt, 'highlights', page.key);
        if (HL.learnStateOf(h) === 'learned') count(h.learnedAt, 'learned', page.key);
      }
    }
    const day = (offset) => {
      const time = shiftDays(now, offset);
      const key = dayKey(time);
      const found = byDay.get(key);
      return { key, time, highlights: found ? found.highlights : 0, learned: found ? found.learned : 0, pages: found ? found.pages : new Set() };
    };
    const total = (d) => d.highlights + d.learned;

    const today = day(0);
    let current = 0;
    for (let offset = total(today) ? 0 : -1; total(day(offset)); offset--) current++;
    let best = current;
    let run = 0;
    let expected = null;
    for (const key of [...byDay.keys()].sort()) {
      run = key === expected ? run + 1 : 1;
      best = Math.max(best, run);
      const [y, m, d] = key.split('-').map(Number);
      expected = dayKey(new Date(y, m - 1, d + 1, 12).getTime());
    }

    const week = (end) => {
      const pageKeys = new Set();
      let highlights = 0;
      let learned = 0;
      for (let i = 0; i < 7; i++) {
        const d = day(end - i);
        highlights += d.highlights;
        learned += d.learned;
        d.pages.forEach((p) => pageKeys.add(p));
      }
      return { highlights, learned, pages: pageKeys.size };
    };

    const days = [];
    for (let offset = -6; offset <= 0; offset++) {
      const { key, time, highlights, learned } = day(offset);
      days.push({ key, time, highlights, learned, today: offset === 0 });
    }
    return {
      today: { highlights: today.highlights, learned: today.learned, total: total(today), goal, goalMet: goal > 0 && total(today) >= goal },
      streak: { current, best, today: total(today) > 0 },
      days,
      week: week(0),
      lastWeek: week(-7)
    };
  }

  // The line under "4-day streak": what to do next, or the best streak so far.
  function streakNote({ current, best, today }) {
    const bestText = `Best: ${best} day${best === 1 ? '' : 's'}`;
    if (!current) return best ? bestText : 'Highlight something or learn a passage';
    if (!today) return 'Highlight or learn something today to keep it going';
    if (best > current) return bestText;
    return current === 1 ? 'Come back tomorrow to keep it going' : 'Your best streak yet';
  }

  // ---- Flashcards ----------------------------------------------------------------
  // A learned passage with a question is a flashcard: the question on the front, the
  // passage and what was learned on the back. Its `review` field holds
  //   due: number       the day it comes back (noon, local time)
  //   interval: number  the days between the last review and that day
  //   ease: number      how fast the interval grows
  // and is added by the first review. Until then the card is due the day after the
  // passage was learned. This is SM-2, simplified: remembering multiplies the
  // interval by the ease (about 1, 3, 8, 22, 62 days), forgetting starts it over.
  const EASE = { start: 2.5, min: 1.3, max: 3 };
  const MAX_INTERVAL = 365;
  const SESSION_SIZE = 10; // cards in one round

  // A stored review with its values in range, or null when it can't be used.
  function cleanReview(review) {
    if (!review || typeof review !== 'object') return null;
    const { due, interval, ease } = review;
    if (![due, interval, ease].every(Number.isFinite) || due <= 0 || due > 8e15) return null;
    return {
      due,
      interval: Math.min(MAX_INTERVAL, Math.max(1, Math.round(interval))),
      ease: Math.min(EASE.max, Math.max(EASE.min, ease))
    };
  }

  function isCard(h) {
    return HL.learnStateOf(h) === 'learned' && !!HL.questionOf(h);
  }

  function reviewOf(h) {
    return cleanReview(h.review) || { due: shiftDays(h.learnedAt, 1), interval: 1, ease: EASE.start };
  }

  // Whole calendar days from `now` until a card is due: 0 or less means due.
  function daysUntilDue(h, now = Date.now()) {
    return Math.round((shiftDays(reviewOf(h).due, 0) - shiftDays(now, 0)) / 86400000);
  }

  // A card's next `review` after answering 'forgot', 'hard' or 'good'.
  function gradeReview(h, result, now = Date.now()) {
    const { interval, ease } = reviewOf(h);
    const days = {
      forgot: 1,
      hard: Math.max(interval + 1, Math.round(interval * 1.2)),
      good: Math.max(interval + 1, Math.round(interval * ease))
    }[result];
    const change = { forgot: -0.2, hard: -0.15, good: 0.1 }[result];
    const next = Math.min(MAX_INTERVAL, days);
    return {
      due: shiftDays(now, next),
      interval: next,
      ease: Math.min(EASE.max, Math.max(EASE.min, Math.round((ease + change) * 100) / 100))
    };
  }

  // The flashcards on these pages:
  //   due:        cards to review today, longest overdue first: [{ highlight, page }]
  //   later:      the others, soonest first
  //   next:       { days, count }: when the soonest of those come back, and how many
  //   noQuestion: learned passages that aren't cards yet because they have no question
  function deck(pages, now = Date.now()) {
    const cards = [];
    let noQuestion = 0;
    for (const page of pages) {
      for (const highlight of page.highlights) {
        if (isCard(highlight)) cards.push({ highlight, page, days: daysUntilDue(highlight, now) });
        else if (HL.learnStateOf(highlight) === 'learned') noQuestion++;
      }
    }
    cards.sort((a, b) => a.days - b.days || a.highlight.learnedAt - b.highlight.learnedAt);
    const later = cards.filter((c) => c.days > 0);
    const next = later.length ? { days: later[0].days, count: later.filter((c) => c.days === later[0].days).length } : null;
    return { due: cards.filter((c) => c.days <= 0), later, next, noQuestion };
  }

  // "tomorrow", "3 days", "2 months": how long until a card comes back.
  function intervalLabel(days) {
    if (days <= 0) return 'today';
    if (days === 1) return 'tomorrow';
    if (days < 45) return `${days} days`;
    if (days < 360) return `${Math.round(days / 30)} months`;
    return '1 year';
  }

  // The same in a sentence: "today", "tomorrow", "in 3 days".
  function comesBack(days) {
    return days <= 1 ? intervalLabel(days) : `in ${intervalLabel(days)}`;
  }

  // Everything, for a backup file. `pictures` are the saved images (HL.pictures.dataUrlsOf).
  function toBackup(pages, now = Date.now(), pictures = {}) {
    const images = pages.some((page) => page.highlights.some((h) => h.image));
    return {
      format: BACKUP_FORMAT,
      version: images ? BACKUP_VERSION : 2,
      exportedAt: new Date(now).toISOString(),
      pages: pages.map(({ url, title, highlights }) => ({ url, title, highlights })),
      ...(images ? { pictures } : {})
    };
  }

  // Backup file text -> [{ key, url, title, highlights, pictures }]. Throws an Error with
  // a message fit for the user when the file can't be used. Bad entries are dropped.
  // `pictures` are the page's saved images, as data: addresses by highlight id; they are
  // checked when they're turned back into pictures (HL.pictures.fromDataUrl).
  function parseBackup(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("This file isn't valid JSON.");
    }
    if (!data || data.format !== BACKUP_FORMAT || !Array.isArray(data.pages)) {
      throw new Error("This isn't a Highlight backup file.");
    }
    if (data.version > BACKUP_VERSION) {
      throw new Error('This backup was made by a newer version of the extension.');
    }
    const pages = [];
    for (const page of data.pages) {
      if (!page || typeof page.url !== 'string' || !Array.isArray(page.highlights)) continue;
      let key;
      try {
        key = HL.pageKey(page.url);
      } catch {
        continue; // not a URL
      }
      let highlights = page.highlights.filter(isValidHighlight).map(cleanHighlight);
      if (!highlights.length) continue;
      // Version 1 kept the Learn more question in the note.
      if (!(data.version >= 2)) highlights = HL.moveLearnNotes(highlights);
      const pictures = {};
      for (const h of highlights) {
        const picture = h.image && data.pictures && data.pictures[h.id];
        if (typeof picture === 'string') pictures[h.id] = picture;
      }
      pages.push({ key, url: page.url, title: typeof page.title === 'string' ? page.title : page.url, highlights, pictures });
    }
    return pages;
  }

  function isValidHighlight(h) {
    if (!h || typeof h.id !== 'string') return false;
    return !!cleanImage(h.image) || (!!h.quote && typeof h.quote.exact === 'string' && h.quote.exact !== '');
  }

  // The `image` field of a saved image with only what belongs in it, or null.
  function cleanImage(image) {
    if (!image || typeof image !== 'object') return null;
    const size = (n) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
    const src = typeof image.src === 'string' && /^(https?:|file:|data:#)/i.test(image.src) ? image.src : '';
    const area = cleanArea(image.area);
    return { src, width: size(image.width), height: size(image.height), ...(area ? { area } : {}) };
  }

  // Where a screenshot was taken, or null when it isn't one.
  function cleanArea(area) {
    if (!area || typeof area !== 'object') return null;
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((key) => (Number.isFinite(area[key]) ? Math.round(area[key]) : NaN));
    return Number.isFinite(x) && Number.isFinite(y) && width > 0 && height > 0 ? { x, y, width, height } : null;
  }

  function cleanHighlight(h) {
    const str = (v) => (typeof v === 'string' ? v : '');
    const position =
      h.position && Number.isFinite(h.position.start) && Number.isFinite(h.position.end)
        ? { start: h.position.start, end: h.position.end }
        : undefined;
    const learn = h.learn === true;
    const learned = !learn && Number.isFinite(h.learnedAt);
    const review = learned ? cleanReview(h.review) : null;
    const image = cleanImage(h.image);
    const text = image ? str(h.text) : str(h.text) || h.quote.exact;
    const rich = image ? null : HL.rich.clean(h.rich, text);
    let clean = {
      id: h.id,
      color: HL.isColor(h.color) ? h.color : HL.parseHex(h.color) || 'yellow', // built-in name or custom "#rrggbb"
      text,
      ...(rich ? { rich } : {}),
      ...(image ? { image } : {}),
      // An image has no quote, except the text a screenshot is found by.
      ...((!image || image.area) && h.quote && typeof h.quote.exact === 'string' && h.quote.exact
        ? { quote: { exact: h.quote.exact, prefix: str(h.quote.prefix), suffix: str(h.quote.suffix) } }
        : {}),
      position,
      createdAt: Number.isFinite(h.createdAt) ? h.createdAt : Date.now(),
      ...(h.bookmark === true && !image ? { bookmark: true } : {}),
      ...(learn ? { learn: true } : {}),
      // Learned (not also to learn): when it was learned, and its review schedule.
      ...(learned ? { learnedAt: h.learnedAt } : {}),
      ...(review ? { review } : {})
    };
    clean = HL.withNote(clean, h.note);
    clean = HL.withQuestion(clean, h.question);
    clean = HL.withAnswer(clean, h.answer);
    clean = HL.withTags(clean, h.tags);
    return clean;
  }

  const KNOWN_FIELDS = ['color', 'text', 'rich', 'image', 'quote', 'position', 'createdAt', 'bookmark', 'learn', 'learnedAt', 'review', 'note', 'question', 'answer', 'tags'];

  // A highlight that came from the website, safe to keep: the fields known here are checked
  // like a backup's, and ones a newer version added stay as they are. Null when it can't be used.
  function fromSync(id, data) {
    const h = { ...data, id };
    if (!isValidHighlight(h)) return null;
    const clean = cleanHighlight(h);
    const out = { id };
    for (const name of Object.keys(data)) {
      const value = KNOWN_FIELDS.includes(name) ? clean[name] : data[name];
      if (name !== 'id' && value !== undefined) out[name] = value;
    }
    return { ...out, color: clean.color, text: clean.text, createdAt: clean.createdAt };
  }

  // Adds `incoming` highlights to `list`, skipping ids already there (existing ones win).
  // A page has one bookmark, so if the merge leaves more than one, only the newest
  // (by createdAt) stays, whether it was already there or came in.
  // Returns { list, added, skipped, droppedBookmarks }: `added` counts incoming
  // highlights that were kept, `skipped` the ones whose id was already there.
  function mergeHighlights(list, incoming) {
    const ids = new Set(list.map((h) => h.id));
    const added = [];
    for (const h of incoming) {
      if (ids.has(h.id)) continue;
      ids.add(h.id);
      added.push(h);
    }
    const merged = keepNewestBookmark([...list, ...added]);
    const kept = new Set(merged);
    return {
      list: merged,
      added: added.filter((h) => kept.has(h)).length,
      skipped: incoming.length - added.length,
      droppedBookmarks: list.length + added.length - merged.length
    };
  }

  function keepNewestBookmark(list) {
    const bookmarks = list.filter((h) => h.bookmark);
    if (bookmarks.length < 2) return list;
    const newest = bookmarks.reduce((a, b) => ((b.createdAt || 0) > (a.createdAt || 0) ? b : a));
    return list.filter((h) => !h.bookmark || h === newest);
  }

  // 1536 -> "2 KB", 12.4 million -> "12 MB". Below 10 MB with one decimal.
  function sizeText(bytes) {
    if (!bytes) return '0 KB';
    let n = bytes / 1024;
    if (n < 999.5) return `${Math.max(1, Math.round(n))} KB`;
    n /= 1024;
    const unit = n < 999.5 ? 'MB' : 'GB';
    if (unit === 'GB') n /= 1024;
    return `${n < 9.95 ? Number(n.toFixed(1)) : Math.round(n)} ${unit}`;
  }

  HL.data = { toPages, siteOf, sites, DATE_PRESETS, dateRange, describeFilters, filterAndSort, searchTerms, toMarkdown, toHtml, toBackup, parseBackup, mergeHighlights, keepNewestBookmark, fromSync, topics, progress, streakNote, dayKey, SESSION_SIZE, isCard, reviewOf, daysUntilDue, gradeReview, deck, intervalLabel, comesBack, sizeText };
})();
