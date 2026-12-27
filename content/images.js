// Saved images on the page: reading a picture to save it, finding it again when the page
// is opened later, and the colored outline that shows it is saved.
//
// The outline is CSS on the page's own <img> (see highlight.css), so it scrolls, clips and
// gets covered like the picture itself. HL.marker passes on what it's asked about a
// saved image, so the rest of the code treats it like any other highlight.
//
// A screenshot is a saved image without an <img>: only its place on the page is known (see
// area.js). Nothing is drawn there until the mouse is over it.
(() => {
  const HL = globalThis.HL;
  const ATTR = 'data-hl-image'; // the highlight's id, on the <img>
  const FLASH_ATTR = 'data-hl-image-flash';
  const COLOR = '--hl-image-color';
  const MAX_BYTES = 3 * 1024 * 1024; // a bigger file is saved smaller
  const MAX_PNG_BYTES = 1024 * 1024; // a screenshot that would be bigger is saved as WebP
  const NEAR = 160;
  const MAX_SIDE = 2000; // ...at most this many pixels wide or high
  const MAX_LABEL = 300;
  const MAX_ADDRESS = 4000;
  const saved = new Map(); // id -> { el, image, color }, or for a screenshot { range, text, image, color }
  const flashTimers = new Map();

  // ---- Which picture -------------------------------------------------------------

  // An address to know the picture by later: the URL, or for a picture inside the page's
  // own code (data:) a short fingerprint. '' for a blob: address, which is new every time.
  function addressOf(url) {
    if (!url || url.startsWith('blob:')) return '';
    if (!url.startsWith('data:')) return url.length <= MAX_ADDRESS ? url : '';
    let hash = 5381;
    for (let i = 0; i < url.length; i++) hash = (hash * 33 + url.charCodeAt(i)) >>> 0;
    return `data:#${url.length}-${hash.toString(36)}`;
  }

  // Every address the element can show its picture from: which one Chrome picks from a
  // srcset depends on the window's size.
  function addressesOf(el) {
    const out = new Set([el.currentSrc, el.src]);
    const sources = el.closest('picture') ? el.closest('picture').querySelectorAll('source') : [];
    for (const { srcset } of [el, ...sources]) {
      for (const candidate of (srcset || '').split(/,\s+/)) {
        const url = candidate.trim().split(/\s+/)[0];
        try {
          if (url) out.add(new URL(url, document.baseURI).href);
        } catch {
          // Not an address.
        }
      }
    }
    return new Set([...out].map(addressOf).filter(Boolean));
  }

  // The address without its ?query, which often only asks for a size.
  function pathOf(address) {
    return address.startsWith('data:') ? address : address.split(/[?#]/)[0];
  }

  // The <img> for a saved highlight, or null when it isn't on the page. The same picture
  // can be there more than once; then it's the one nearest to where it was.
  function find({ image, position }) {
    if (!image || !image.src) return null;
    const all = [...document.images].filter((el) => !el.hasAttribute(ATTR));
    let matches = all.filter((el) => addressesOf(el).has(image.src));
    if (!matches.length) matches = all.filter((el) => [...addressesOf(el)].some((address) => pathOf(address) === pathOf(image.src)));
    if (matches.length < 2 || !position) return matches[0] || null;
    const index = HL.anchor.buildIndex();
    const distance = (el) => Math.abs((HL.anchor.offsetOf(index, el) ?? Infinity) - position.start);
    return matches.map((el) => ({ el, d: distance(el) })).reduce((a, b) => (b.d < a.d ? b : a)).el;
  }

  // The <img> that was right-clicked. `point` is that click: { target, x, y }. Sites often
  // lay something see-through over a picture, and Chrome looks through that too, so go by
  // the address it reports.
  function clicked(src, point) {
    const shows = (el) => el instanceof HTMLImageElement && (el.currentSrc === src || el.src === src);
    const under = point ? [point.target, ...document.elementsFromPoint(point.x, point.y)] : [];
    return under.find(shows) || [...document.images].find(shows) || null;
  }

  // What a picture shows, in words: its description, or the caption under it. Also for the
  // charts, tables and videos a screenshot can be of.
  function labelOf(el) {
    const figure = el.closest('figure');
    const caption = figure && figure.querySelectorAll('img').length <= 1 ? figure.querySelector('figcaption') : null;
    const own = el.localName === 'table' ? el.caption : el.localName === 'svg' ? el.querySelector(':scope > title') : null;
    const words = [el.alt, el.getAttribute('aria-label'), own && own.textContent, caption && caption.textContent, el.getAttribute('title')].map((text) =>
      String(text || '').replace(/\s+/g, ' ').trim()
    );
    return (words.find(Boolean) || '').slice(0, MAX_LABEL);
  }

  // ---- Reading the picture -------------------------------------------------------

  // Resolves with { blob, width, height }, or null when the picture can't be read.
  // `capture` returns a screenshot of the tab as a data: address.
  //
  // First choice is the file itself, asked for the way the page did. Another website can
  // refuse that; then what's on screen is cut out of a screenshot.
  async function read(src, el, capture) {
    const file = await download(src);
    if (file) {
      const kept = file.type.startsWith('image/svg') ? await fromSvg(file, el) : await prepare(file);
      if (kept) return kept;
    }
    return el ? cutOut(el, capture) : null;
  }

  async function download(src) {
    // The page's own copy may have been stored without the site's permission to read it,
    // so if that fails ask the site once more.
    for (const cache of ['force-cache', 'reload']) {
      try {
        const response = await fetch(src, { cache });
        if (!response.ok) return null;
        return await response.blob();
      } catch {
        if (/^(data|blob):/.test(src)) return null;
      }
    }
    return null;
  }

  // The file as it is, or made smaller when it's very big or a type we don't keep.
  async function prepare(file) {
    let bitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      return null; // not a picture
    }
    const { width, height } = bitmap;
    if (HL.pictures.TYPES.includes(file.type) && file.size <= MAX_BYTES) {
      bitmap.close();
      return { blob: file, width, height };
    }
    return draw(bitmap, width, height, Math.min(1, MAX_SIDE / Math.max(width, height)));
  }

  // A drawing (SVG) can hold scripts, so it's saved as a picture of itself, at twice the
  // size it has on the page to stay sharp.
  async function fromSvg(file, el) {
    const box = el && el.getBoundingClientRect();
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const width = (box && box.width) || img.naturalWidth || 300;
      const height = (box && box.height) || img.naturalHeight || 150;
      return await draw(img, width, height, Math.min(2, MAX_SIDE / Math.max(width, height)));
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // `crisp` is for text and lines, which WebP blurs a little: PNG, unless that gets too big.
  async function draw(source, width, height, scale, from = null, crisp = false) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (from) context.drawImage(source, from.x, from.y, from.width, from.height, 0, 0, canvas.width, canvas.height);
    else context.drawImage(source, 0, 0, canvas.width, canvas.height);
    if (source.close) source.close();
    const encode = (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    let blob = crisp ? await encode('image/png') : null;
    if (!blob || blob.size > MAX_PNG_BYTES) blob = await encode('image/webp', 0.9);
    return blob && { blob, width: canvas.width, height: canvas.height };
  }

  async function cutOut(el, capture) {
    // Only what's on screen can be saved, so bring in a picture that's partly outside.
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const box = visibleBox(el);
    return box && cut(box, capture);
  }

  // A part of the window, { left, top, width, height }, out of a screenshot of the tab.
  // Resolves like read().
  async function cut(box, capture, crisp = false) {
    try {
      const shot = HL.pictures.fromDataUrl(await capture());
      const bitmap = shot && (await createImageBitmap(shot));
      if (!bitmap) return null;
      const scale = bitmap.width / window.innerWidth; // screen pixels per page pixel
      const from = { x: box.left * scale, y: box.top * scale, width: box.width * scale, height: box.height * scale };
      return await draw(bitmap, box.width, box.height, scale, from, crisp);
    } catch {
      return null;
    }
  }

  // The part of the picture that can be seen: inside the window, and inside every box
  // around it that cuts off what doesn't fit. null when that's nothing.
  function visibleBox(el, box = el.getBoundingClientRect()) {
    let { left, top, right, bottom } = box;
    const clip = (r) => {
      left = Math.max(left, r.left);
      top = Math.max(top, r.top);
      right = Math.min(right, r.right);
      bottom = Math.min(bottom, r.bottom);
    };
    clip({ left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight });
    for (let up = el && el.parentElement; up && up !== document.body && up !== document.documentElement; up = up.parentElement) {
      if (getComputedStyle(up).overflow !== 'visible') clip(up.getBoundingClientRect());
    }
    return right - left >= 1 && bottom - top >= 1 ? { left, top, right, bottom, width: right - left, height: bottom - top } : null;
  }

  // ---- The outline ---------------------------------------------------------------

  // Puts a saved image back on the page: true when its place was found. `index` is the page
  // text (HL.anchor.buildIndex).
  function restore(h, index) {
    const { area } = h.image;
    if (!area) {
      const el = find(h);
      if (el) mark(h, el);
      return !!el;
    }
    const at = h.quote && HL.anchor.locate(index, h);
    const range = at && HL.anchor.toRange(index, at.start, at.end);
    if (h.quote && !range) return false;
    unmark(h.id);
    saved.set(h.id, { range: range || null, text: h.quote ? h.quote.exact : '', image: h.image, color: h.color });
    return true;
  }

  // Where it is in the window: null while it isn't shown.
  function boxOf({ el, range, image }) {
    return el ? el.getBoundingClientRect() : HL.area.boxOf(range, image.area);
  }

  function visiblePart(entry) {
    const box = boxOf(entry);
    return box && visibleBox(entry.el || null, box);
  }

  function mark(h, el) {
    unmark(h.id);
    saved.set(h.id, { el, image: h.image, color: h.color });
    el.setAttribute(ATTR, h.id);
    recolor(h.id, h.color);
  }

  function unmark(id) {
    const entry = saved.get(id);
    if (!entry) return;
    saved.delete(id);
    if (!entry.el) return;
    for (const name of [ATTR, FLASH_ATTR]) entry.el.removeAttribute(name);
    entry.el.style.removeProperty(COLOR);
    if (!entry.el.getAttribute('style')) entry.el.removeAttribute('style');
  }

  function unmarkAll() {
    [...saved.keys()].forEach(unmark);
  }

  function recolor(id, color) {
    const entry = saved.get(id);
    if (!entry) return;
    entry.color = color;
    if (entry.el) entry.el.style.setProperty(COLOR, HL.colorValue(color));
  }

  // Still on the page and still showing the saved picture: sites reuse an <img> for
  // another picture, in a slideshow for example. For a screenshot: the text it's measured
  // from is still there. Highlighting that text moves it, and then it's looked up again.
  function isIntact(id) {
    const { el, range, text, image } = saved.get(id) || {};
    if (!image) return false;
    if (image.area) return !range || (range.startContainer.isConnected && range.toString() === text);
    if (!el || !el.isConnected || el.getAttribute(ATTR) !== id) return false;
    if (!image.src) return true;
    return [...addressesOf(el)].some((address) => address === image.src || pathOf(address) === pathOf(image.src));
  }

  function startOf(id) {
    const entry = saved.get(id);
    if (!entry || (entry.el && !entry.el.isConnected)) return null;
    const range = entry.range ? entry.range.cloneRange() : document.createRange();
    if (entry.el) range.setStartBefore(entry.el);
    else if (!entry.range) range.setStart(document.body, 0);
    range.collapse(true);
    return range;
  }

  // Where the picture's button goes: its top left corner, as far as that can be seen.
  // The toolbar is placed around it.
  function cornerOf(id) {
    const entry = saved.get(id);
    const box = entry && visiblePart(entry);
    if (!box) return null;
    const size = 30;
    const left = Math.min(box.left + 8, box.right - size);
    const top = Math.min(box.top + 8, box.bottom - size);
    return { left, top, right: left + size, bottom: top + size, width: size, height: size };
  }

  // The saved image under the mouse: its id, or null. A picture comes before the screenshots
  // it's in, and a small screenshot before a big one. A screenshot of much of the window only
  // counts near its corner, or its button would be there wherever the mouse goes.
  function at(x, y) {
    let best = null;
    for (const [id, entry] of saved) {
      const box = entry.el ? boxOf(entry) : visiblePart(entry);
      if (!box || x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
      if (entry.el && document.elementsFromPoint(x, y).includes(entry.el)) return id;
      const size = box.width * box.height;
      const far = x > box.left + NEAR || y > box.top + NEAR;
      if (far && size > (window.innerWidth * window.innerHeight) / 3) continue;
      if (!entry.el && (!best || size < best.size)) best = { id, size };
    }
    return best && best.id;
  }

  // Scrolls to a screenshot's place, in the window or in the part of the page that scrolls.
  function scrollToArea({ range, image }) {
    for (let up = range && range.startContainer.parentElement; up && up !== document.body && up !== document.documentElement; up = up.parentElement) {
      if (up.scrollHeight > up.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(up).overflowY)) {
        range.startContainer.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    const box = HL.area.boxOf(range, image.area);
    if (box) window.scrollBy({ top: box.top - Math.max(16, (window.innerHeight - box.height) / 2), behavior: 'smooth' });
  }

  // Points out a saved image, after scrolling to it unless `scroll` is false.
  function flash(id, { scroll = true } = {}) {
    const entry = saved.get(id);
    if (!entry || (entry.el && !entry.el.isConnected)) return false;
    if (!entry.el) {
      if (scroll) scrollToArea(entry);
      HL.toolbar.flashFrame(() => (saved.get(id) === entry ? boxOf(entry) : null), entry.color);
      return true;
    }
    const { el } = entry;
    if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.removeAttribute(FLASH_ATTR);
    void el.offsetWidth; // restart the animation
    el.setAttribute(FLASH_ATTR, '');
    clearTimeout(flashTimers.get(id));
    flashTimers.set(
      id,
      setTimeout(() => {
        flashTimers.delete(id);
        el.removeAttribute(FLASH_ATTR);
      }, 2000)
    );
    return true;
  }

  HL.images = {
    addressOf,
    find,
    clicked,
    labelOf,
    read,
    cut,
    restore,
    mark,
    unmark,
    unmarkAll,
    recolor,
    has: (id) => saved.has(id),
    idOf: (el) => (el && el.getAttribute(ATTR)) || null,
    any: () => saved.size > 0,
    anyArea: () => [...saved.values()].some((entry) => !entry.el),
    boxOf: (id) => (saved.has(id) ? boxOf(saved.get(id)) : null),
    isIntact,
    startOf,
    cornerOf,
    at,
    flash
  };
})();
