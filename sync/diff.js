// Comparing two versions of a highlight, for sync. The website uses this file too, so that
// both send the same kind of changes. No DOM and no chrome.* calls.
(() => {
  const HL = (globalThis.HL = globalThis.HL || {});
  // One state in five fields (see withLearnState). The server replaces them together: merged
  // one by one, "to learn" and "learned" could end up on the same highlight.
  const LEARN_FIELDS = ['learn', 'question', 'learnedAt', 'answer', 'review'];

  // Whether two values from JSON are equal. A field that is undefined counts as missing.
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const names = (o) => Object.keys(o).filter((k) => o[k] !== undefined);
    const keys = names(a);
    return keys.length === names(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }

  // What changed from `before` to `after`: { set, unset }, or null when nothing did. Only the
  // fields that changed, so edits made in two places both survive.
  function difference(before, after) {
    const has = (o, name) => Object.hasOwn(o, name) && o[name] !== undefined;
    const names = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    const changed = new Set(names.filter((name) => !same(before[name], after[name])));
    if (LEARN_FIELDS.some((name) => changed.has(name))) {
      LEARN_FIELDS.forEach((name) => (has(before, name) || has(after, name)) && changed.add(name));
    }
    const set = {};
    const unset = [];
    for (const name of changed) {
      if (has(after, name)) set[name] = after[name];
      else unset.push(name);
    }
    return changed.size ? { set, unset } : null;
  }

  // `mine` with what changed from `base` to `theirs`. Where both changed the same field, mine
  // stays: it's sent next, and the last to arrive wins. Without a `base` (the two were never
  // in step) theirs wins, and only fields it doesn't have are kept.
  function merge(base, mine, theirs) {
    if (!base) {
      const kept = { ...mine };
      if (LEARN_FIELDS.some((name) => theirs[name] !== undefined)) LEARN_FIELDS.forEach((name) => delete kept[name]);
      return { ...kept, ...theirs };
    }
    const change = difference(base, theirs);
    if (!change) return mine;
    const own = difference(base, mine) || { set: {}, unset: [] };
    const taken = new Set([...Object.keys(own.set), ...own.unset]);
    if (LEARN_FIELDS.some((name) => taken.has(name))) LEARN_FIELDS.forEach((name) => taken.add(name));
    const next = { ...mine };
    for (const name of change.unset) if (!taken.has(name)) delete next[name];
    for (const [name, value] of Object.entries(change.set)) if (!taken.has(name)) next[name] = value;
    return next;
  }

  HL.diff = { same, difference, merge };
})();
