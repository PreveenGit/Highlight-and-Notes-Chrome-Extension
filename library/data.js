// Pure data functions for the library: no DOM and no chrome.* calls, so the
// test harness can exercise them directly. Depends on shared/common.js.
(() => {
  const HL = globalThis.HL;
  const BACKUP_FORMAT = 'highlight-backup';
  const BACKUP_VERSION = 2; // 2: Learn more has its own question (1 kept it in the note)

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

  // Applies search, color and topic filters, then sorts.
  //   query:  every word must appear in the highlight text, its note, question,
  //           what was learned or its topics, or the page title or URL; a word
  //           starting with # matches topics that start with it ("#bio")
  //   colors: color names to keep (empty = all)
  //   tag:    a topic to keep ('' = all)
  //   sort:   newest | oldest | site | most
  //   learn:  'open' to keep only highlights to learn, 'done' only learned ones
  //           (true means 'open')
  // Returns { pages, timeline, count }. Pages keep only their matching highlights,
  // in page order; the timeline is every match, newest first (or oldest first).
  // For 'done' the timeline is ordered by when each was learned.
  function filterAndSort(pages, { query = '', colors = [], tag = '', sort = 'newest', learn = false } = {}) {
    const terms = searchTerms(query);
    const colorSet = new Set(colors);
    const want = learn === true ? 'open' : learn;
    const out = [];
    for (const page of pages) {
      const pageText = `${page.title}\n${page.url}`.toLowerCase();
      const highlights = page.highlights.filter((h) => {
        if (want === 'open' && HL.learnStateOf(h) !== 'learn') return false;
        if (want === 'done' && HL.learnStateOf(h) !== 'learned') return false;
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
    const when = (h) => (want === 'done' ? h.learnedAt : h.createdAt);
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
        lines.push(`> ${marks}${String(h.text).replace(/\s+/g, ' ').trim()}`, '');
        block('Note', HL.noteOf(h));
        if (state !== 'none') block('Question', HL.questionOf(h));
        if (state === 'learned') block('Learned', HL.answerOf(h));
        block('Topics', HL.tagsOf(h).map((t) => '#' + t).join(' '));
      }
    }
    return lines.join('\n').trim() + '\n';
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

  function toBackup(pages, now = Date.now()) {
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date(now).toISOString(),
      pages: pages.map(({ url, title, highlights }) => ({ url, title, highlights }))
    };
  }

  // Backup file text -> [{ key, url, title, highlights }]. Throws an Error with a
  // message fit for the user when the file can't be used. Bad entries are dropped.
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
      pages.push({ key, url: page.url, title: typeof page.title === 'string' ? page.title : page.url, highlights });
    }
    return pages;
  }

  function isValidHighlight(h) {
    return !!h && typeof h.id === 'string' && !!h.quote && typeof h.quote.exact === 'string' && h.quote.exact !== '';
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
    let clean = {
      id: h.id,
      color: HL.isColor(h.color) ? h.color : HL.parseHex(h.color) || 'yellow', // built-in name or custom "#rrggbb"
      text: str(h.text) || h.quote.exact,
      quote: { exact: h.quote.exact, prefix: str(h.quote.prefix), suffix: str(h.quote.suffix) },
      position,
      createdAt: Number.isFinite(h.createdAt) ? h.createdAt : Date.now(),
      ...(h.bookmark === true ? { bookmark: true } : {}),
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

  HL.data = { toPages, siteOf, filterAndSort, searchTerms, toMarkdown, toBackup, parseBackup, mergeHighlights, topics, progress, streakNote, dayKey, SESSION_SIZE, isCard, reviewOf, daysUntilDue, gradeReview, deck, intervalLabel, comesBack };
})();
