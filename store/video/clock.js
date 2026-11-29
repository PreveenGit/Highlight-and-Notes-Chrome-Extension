// Promo video only (store/video/record.mjs). Loaded first in every frame the promo
// shows (the article and the extension UIs), so the frame's motion follows the
// video's clock instead of the wall clock: the recorder takes a screenshot per frame
// and that takes far longer than 1/30 s.
//   - CSS animations and transitions are paused and stepped to the video time.
//   - Timers of 300 ms or more (toasts, the bookmark glow) run on video time; shorter
//     ones (plumbing like debounces and the chrome stub's events) stay real.
//   - Smooth scrolls are handed to the stage, which eases them on video time.
//   - Shadow roots are remembered (the page toolbar's is closed) so the stage can find
//     buttons to point the cursor at.
(() => {
  const shadows = [];
  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attachShadow.call(this, init);
    shadows.push(root);
    return root;
  };

  let now = 0; // video time in ms, set by the stage
  const realSetTimeout = window.setTimeout.bind(window);
  const realClearTimeout = window.clearTimeout.bind(window);
  const timers = new Map();
  let nextId = 1e7;
  window.setTimeout = (fn, ms = 0, ...args) => {
    if (typeof fn !== 'function' || !(ms >= 300)) return realSetTimeout(fn, ms, ...args);
    const id = nextId++;
    timers.set(id, { at: now + ms, fn, args });
    return id;
  };
  window.clearTimeout = (id) => {
    if (timers.has(id)) timers.delete(id);
    else realClearTimeout(id);
  };

  const started = new Map(); // animation -> video time it was first seen
  const finished = new WeakSet();
  function animations() {
    return [document, ...shadows].flatMap((root) => (root.getAnimations ? root.getAnimations() : []));
  }

  function tick(ms) {
    now = ms;
    for (const [id, timer] of [...timers]) {
      if (timer.at > now) continue;
      timers.delete(id);
      try {
        timer.fn(...timer.args);
      } catch (err) {
        console.error(err);
      }
    }
    const live = new Set();
    for (const anim of animations()) {
      if (finished.has(anim)) continue;
      live.add(anim);
      if (!started.has(anim)) {
        started.set(anim, now);
        anim.pause();
      }
      const local = now - started.get(anim);
      const end = anim.effect ? anim.effect.getComputedTiming().endTime : Infinity;
      if (Number.isFinite(end) && local >= end) {
        finished.add(anim);
        started.delete(anim);
        anim.finish();
      } else {
        anim.currentTime = local;
      }
    }
    for (const anim of [...started.keys()]) if (!live.has(anim)) started.delete(anim);
  }

  const scrollIntoView = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (options) {
    const stage = parent !== window && parent.__promo;
    if (stage && options && options.behavior === 'smooth') stage.scrollIntoView(window, this, options);
    else scrollIntoView.call(this, options);
  };

  window.__promoClock = { tick, shadows };
})();
