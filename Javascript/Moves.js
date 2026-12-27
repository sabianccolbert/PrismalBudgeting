// Moves: the site's small animations, for any page (window.Moves). A number counting to its new amount, things gliding to
// a new place in a list, a card unfolding, something sliding in from a side, a bar filling, a line drawn through words, one
// theme spreading over another, a ring around a tap, and the stars. Whatever they show is already so before they start: the page has
// the new amount, order, or answer at once, and the animation only catches the eye up. Reduced Motion (and a page in the
// background) skips every one. The ones made of keyframes are the browser's own animations, so what waits for a page to be
// still (Layout.js whenAnimationsDone) waits for them too; the ones drawn a frame at a time (run) are whenStill's.

window.Moves = (() => {
  "use strict";

  const EASE = "cubic-bezier(0.2, 0.7, 0.3, 1)";
  const allowed = () => !window.lessMotion() && document.visibilityState === "visible" && typeof Element.prototype.animate === "function";
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  // Keyframes on an element (null when nothing may move)
  function play(el, frames, options = {}) {
    if (!el || !allowed()) return null;
    return el.animate(frames, { duration: 260, easing: EASE, ...options });
  }

  // draw(how far along, 0 to 1) each frame for ms, then once at 1. It goes by the clock, so a slow device shows fewer steps
  // of it, never a longer one. Returns what stops it where it is.
  const running = new Set(); // What's being drawn a frame at a time
  let stillWaits = []; // What waits for none to be (whenStill)
  function run(ms, draw) {
    let start = null;
    const one = { frame: 0 };
    const over = () => {
      running.delete(one);
      if (running.size === 0) stillWaits.splice(0).forEach(done => done());
    };
    const step = (now) => {
      if (start === null) start = now;
      const done = Math.min(1, (now - start) / ms);
      if (done < 1) one.frame = requestAnimationFrame(step);
      draw(done);
      if (done === 1) over();
    };
    running.add(one);
    one.frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(one.frame); over(); };
  }

  // Resolves once nothing's being drawn a frame at a time (the calendar's water, a number counting): what long work waits
  // for beside whenAnimationsDone, which only knows the browser's own animations
  // (Asked again each time: one that's stopped to start another, like a second splash, isn't still yet)
  async function whenStill() {
    while (running.size > 0) await new Promise(done => stillWaits.push(done));
  }

  // Run something once an element is on the screen (scrolled to, or its card opened)
  function whenSeen(el, then) {
    if (typeof IntersectionObserver !== "function") return then();
    const watcher = new IntersectionObserver((seen) => {
      if (!seen.some(one => one.isIntersecting)) return;
      watcher.disconnect();
      then();
    });
    watcher.observe(el);
  }

  // ---------- Numbers ----------

  // An amount counts to its new one, green on its way up and red on its way down. The element has the new amount's words
  // from the start (for screen readers, and anything that reads the page); what's on the way is only drawn over them
  // (budgetStyle.css .isCounting). The first amount an element gets is just shown. value: a number, or null for none.
  const COUNT_MS = 650;
  const counts = new WeakMap(); // An element -> { value, at (what it shows on the way), stop }
  function count(el, value, words) {
    if (!el) return;
    const was = counts.get(el);
    el.textContent = words(value);
    if (was && was.value === value) return; // (On its way there already, or there)
    was?.stop?.();
    const now = { value, at: value, stop: null };
    counts.set(el, now);
    const from = was ? was.at : null;
    const end = () => {
      el.classList.remove("isCounting", "isRising", "isFalling");
      delete el.dataset.counting;
      now.stop = null;
      now.at = value;
    };
    end();
    if (typeof from !== "number" || typeof value !== "number" || from === value || !allowed()) return;
    const show = (t) => {
      now.at = Math.round((from + (value - from) * easeOut(t)) * 100) / 100;
      el.dataset.counting = words(now.at);
    };
    show(0);
    el.classList.add("isCounting", value > from ? "isRising" : "isFalling");
    const stop = run(COUNT_MS, (t) => (t < 1 ? show(t) : end()));
    now.stop = () => { stop(); el.classList.remove("isCounting", "isRising", "isFalling"); delete el.dataset.counting; };
  }

  // A small count that changed: the new number comes up into place, or down when there are fewer
  function tick(el, up = true) {
    play(el, [{ transform: `translateY(${up ? 70 : -70}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 240 });
  }

  // ---------- Places ----------

  const glides = new WeakMap(); // An element -> its glide, while it's on its way

  // Where an element's own place is, whatever glide it's in (what a drag measures the others by)
  function restingBox(el) {
    const box = el.getBoundingClientRect();
    if (glides.get(el)?.playState !== "running") return box;
    const moved = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return new DOMRect(box.x - moved.e, box.y - moved.f, box.width, box.height);
  }

  // change() puts things in new places, and each glides there from where it was. items(): the things, asked for before the
  // change and after it. key(el): what makes one the same thing when the change draws them all again. One that wasn't there
  // before fades in (fresh: false leaves it be). One the change took away is just gone, or slides off to the side, over
  // what's there now, when leaving(el) gives the box to lay it over. Returns what change() does.
  function glide(items, change, { key = (el) => el, ms = 260, fresh = false, leaving = null } = {}) {
    if (!allowed()) return change();
    const was = new Map([...items()].map(el => [key(el), { el, box: el.getBoundingClientRect() }]));
    const result = change();
    const now = [...items()];
    for (const el of now) {
      glides.get(el)?.cancel();
      const from = was.get(key(el))?.box;
      if (!from) {
        if (fresh && was.size > 0) play(el, [{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: ms });
        continue;
      }
      const to = el.getBoundingClientRect();
      const across = from.left - to.left;
      const down = from.top - to.top;
      if ((Math.abs(across) < 1 && Math.abs(down) < 1) || !to.height || !from.height) continue;
      glides.set(el, play(el, [{ transform: `translate(${across}px, ${down}px)` }, { transform: "none" }], { duration: ms }));
    }
    if (leaving) {
      const still = new Set(now.map(key));
      [...was].filter(([name, { el, box }]) => !still.has(name) && !el.isConnected && box.height > 0).forEach(([, { el, box }], at) => {
        const over = leaving(el);
        if (over) slideOff(el, box, over, Math.min(at, 6) * 25);
      });
    }
    return result;
  }

  // What's off the page already slides off to the side from where it was (box), laid over the card it was on. It's only for
  // the eye: nothing can press it, and a screen reader doesn't have it.
  function slideOff(el, box, over, delay) {
    const place = over.getBoundingClientRect();
    const holder = el.parentElement ? el.parentElement.cloneNode(false) : document.createElement("div");
    holder.removeAttribute("id");
    holder.classList.add("isSlidingOff"); // (budgetStyle.css)
    holder.inert = true;
    holder.setAttribute("aria-hidden", "true");
    holder.style.left = `${box.left - place.left - over.clientLeft}px`;
    holder.style.top = `${box.top - place.top - over.clientTop}px`;
    holder.style.width = `${box.width}px`;
    holder.append(el);
    over.append(holder);
    const moving = play(el, [{ transform: "none", opacity: 1 }, { transform: "translateX(48px)", opacity: 0 }], { duration: 200, delay, easing: "ease-in", fill: "forwards" });
    const end = () => holder.remove();
    if (moving) moving.finished.then(end, end);
    else end();
  }

  // Something new slides in from the side it comes from (step 1: the right, going forward; -1: the left).
  // within: nothing of it shows past the box it's in (but its glow), for a box that doesn't cut off what's in it. (The box
  // is what's cut, once, for as long as it takes: a cut that changes on the way has all of it drawn again every frame.)
  const GLOW = 20; // How far a glow around something can reach, in pixels
  function slideIn(el, step, { from = 70, ms = 260, within = false } = {}) {
    if (!el || !allowed()) return;
    glides.get(el)?.cancel();
    const moving = play(el, [{ transform: `translateX(${step * from}px)`, opacity: 0.15 }, { transform: "none", opacity: 1 }], { duration: ms });
    glides.set(el, moving);
    if (!within) return;
    const box = el.parentElement;
    box.style.clipPath = `inset(-100vmax ${-GLOW}px)`;
    const end = () => { if (glides.get(el) === moving) box.style.clipPath = ""; };
    moving.finished.then(end, end);
  }

  // ---------- Cards ----------

  // Runs something once the page has slid in (Layout.js settlePage), or right away when it has
  function whenSettled(then) {
    if (PAGE_SETTLED) then();
    else document.addEventListener("page:settled", then, { once: true });
  }

  // Everything on the page after an element: what moves as it grows or shrinks
  function below(el) {
    const found = [];
    for (let at = el; at && at.id !== "transitionContainer"; at = at.parentElement) for (let next = at.nextElementSibling; next; next = next.nextElementSibling) found.push(next);
    return found;
  }

  // A card opens or shuts (change() does it, all at once), and its height follows: what's under it slides instead of
  // jumping. What it holds stays in sight while it shuts (budgetStyle.css .isFolding).
  const folds = new WeakMap(); // A card -> its fold, while it moves
  function fold(card, change) {
    if (!allowed() || !PAGE_SETTLED) return change();
    const from = card.getBoundingClientRect().height; // (0 while all of it is hidden)
    folds.get(card)?.cancel();
    card.classList.remove("isFolding");
    change();
    const to = card.getBoundingClientRect().height;
    if (Math.abs(to - from) < 2) return;
    card.classList.add("isFolding");
    // (The card and all that's under it are pictures of their own meanwhile, so a card that grows only moves them)
    const pictures = [card, ...below(card)];
    pictures.forEach(el => { el.style.willChange = "transform"; });
    const at = (height) => ({ height: `${height}px`, overflow: "clip", ...(height ? {} : { paddingBlock: "0px" }) });
    const moving = play(card, [at(from), at(to)], { duration: Math.min(420, 220 + Math.abs(to - from) / 6) });
    folds.set(card, moving);
    const end = () => {
      if (folds.get(card) !== moving) return; // (Tapped again on the way)
      folds.delete(card);
      pictures.forEach(el => { el.style.willChange = ""; });
      card.classList.remove("isFolding");
    };
    moving.finished.then(end, end);
  }

  // ---------- Bars and words ----------

  // A bar fills to its share of the way (0 to 100) once it's on the screen: from empty the first time (key says which bar
  // it is, however often its card is drawn again), and after that from where it last was. then(): once it's there.
  // starting(): as it starts.
  const FILL_MS = 800;
  const filled = new Map(); // A bar's key -> the share it last showed
  function fill(el, share, key, then = null, starting = null) {
    el.style.width = `${share}%`;
    const from = filled.get(key) ?? 0;
    if (from === share || !allowed()) {
      filled.set(key, share);
      return;
    }
    const empty = play(el, [{ width: `${from}%` }, { width: `${from}%` }], { duration: 1, fill: "forwards" });
    whenSeen(el, () => {
      filled.set(key, share);
      const moving = play(el, [{ width: `${from}%` }, { width: `${share}%` }], { duration: FILL_MS });
      empty.cancel();
      if (moving) starting?.();
      if (moving && then) moving.finished.then(() => { if (el.isConnected) then(); }, () => {});
    });
  }

  // A line is drawn through words, from their start to their end. Drawn again partway (their list redrawn as it saves), it
  // goes on from there: key says whose words they are.
  const STRIKE_MS = 320;
  const strikes = new Map(); // A key -> when its line started
  function strike(el, key, starting = false) {
    if (starting) strikes.set(key, performance.now());
    const gone = performance.now() - (strikes.get(key) ?? -Infinity);
    if (gone >= STRIKE_MS) {
      strikes.delete(key);
      return;
    }
    // (The words' own line, which is there already, is hidden while this one is drawn over it)
    const line = { textDecorationColor: "transparent", backgroundImage: "linear-gradient(currentColor, currentColor)", backgroundRepeat: "no-repeat", backgroundPosition: "0 55%" };
    const drawing = play(el, [{ ...line, backgroundSize: "0% 1.5px" }, { ...line, backgroundSize: "100% 1.5px" }], { duration: STRIKE_MS, easing: "ease-out" });
    if (drawing) drawing.currentTime = gone;
  }

  // ---------- Taps ----------

  // Where the last tap was, for what spreads out from it. With no tap just now (a key was pressed): the middle of what has
  // the focus, or of the screen.
  const TAP_MS = 1500;
  let lastTap = { x: 0, y: 0, at: -Infinity };
  document.addEventListener("pointerdown", (event) => { lastTap = { x: event.clientX, y: event.clientY, at: performance.now() }; }, { capture: true, passive: true });
  function tapPoint() {
    if (performance.now() - lastTap.at < TAP_MS) return { x: lastTap.x, y: lastTap.y };
    const on = document.activeElement;
    return on && on !== document.body && on.getClientRects().length ? middleOf(on) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  }
  function middleOf(el) {
    const box = el.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  // A soft ring spreads out from a point and is gone (stylesheet.css .tapRing). It's only for the eye: nothing can press it.
  function ring({ x, y }, { across = 150, ms = 520, faint = 0.55, easing = EASE, from = 0.1, wide = false } = {}) {
    if (!allowed()) return;
    const el = document.createElement("span");
    el.className = `tapRing${wide ? " isWide" : ""}`;
    el.setAttribute("aria-hidden", "true");
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.append(el);
    const size = across / el.offsetWidth;
    const moving = play(el, [{ transform: `scale(${size * from})`, opacity: faint }, { transform: `scale(${size})`, opacity: 0 }], { duration: ms, easing, fill: "forwards" });
    const end = () => el.remove();
    moving.finished.then(end, end);
  }

  // One from each tap of the + and of the tabs (Modern's dock, Classic's tabs)
  document.addEventListener("click", (event) => {
    const on = event.target.closest?.("#addEntryButton, a.dockTab, a.pageTab");
    if (on) ring(event.detail > 0 ? { x: event.clientX, y: event.clientY } : middleOf(on));
  }, { capture: true });

  // ---------- The whole page ----------

  // change() changes how the whole page looks (a theme), and the new look spreads over the last one in a circle from the tap,
  // with a ring at its edge that goes on through the stars. What's cut away is a picture of the page as it was (stylesheet.css
  // ::view-transition), so the page can be used right away. Resolves to what change() does, which a browser that has no such
  // pictures does at once, and one that can't cut them so has the last look fade out. While the page is still sliding in,
  // it's at once too: Safari can crash when it takes a picture of a page that is.
  const SPREAD_MS = 700;
  const SPREAD_EASE = "cubic-bezier(0.35, 0, 0.35, 1)";
  let spreading = null; // The newest one: one that starts ends the one before it
  async function spread(change) {
    if (!allowed() || !PAGE_SETTLED || typeof document.startViewTransition !== "function") return change();
    const page = document.documentElement;
    const { x, y } = tapPoint();
    const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 20;
    // (All of the picture but a circle)
    const cut = (r) => `path(evenodd, "M-9999 -9999H9999V9999H-9999Z M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z")`;
    const cuts = typeof CSS !== "undefined" && CSS.supports("clip-path", cut(1));
    page.classList.remove("isFading");
    page.classList.toggle("isSpreading", cuts);
    let result;
    const one = document.startViewTransition(() => {
      result = change();
      page.classList.add("isFading");
    });
    spreading = one;
    const end = () => { if (spreading === one) page.classList.remove("isFading", "isSpreading"); };
    one.finished.then(end, end);
    one.ready.then(() => {
      if (!cuts || spreading !== one) return;
      page.animate([{ clipPath: cut(1) }, { clipPath: cut(far) }], { duration: SPREAD_MS, easing: SPREAD_EASE, fill: "forwards", pseudoElement: "::view-transition-old(root)" });
      ring({ x, y }, { across: far * 2, ms: SPREAD_MS, faint: 0.8, easing: SPREAD_EASE, from: 0, wide: true });
      ringStars({ x, y });
    }).catch(() => {}); // (Skipped: the change is made all the same)
    await one.updateCallbackDone;
    return result;
  }

  // The stars burst outward from an element, as they do from a tap there
  function burst(el) {
    if (!allowed() || window.stillStars() || !window.STARFIELD?.isCanvasReady || !el?.getClientRects().length) return;
    const { x, y } = middleOf(el);
    window.STARFIELD.sendPointer("POINTER_DOWN", x, y, performance.now());
  }

  // Always-Gentle Waves (Settings' Reduced Motion card, off to start: Boot.js Motion)
  const gentleWaves = () => allowed() && !!window.Motion?.isOn("waves");

  // A ring goes through the starfield from an element (or a point), and the stars bob as it passes. inward: it closes in on
  // it instead
  function ringStars(from, inward = false) {
    if (!from || !allowed() || window.stillStars() || !window.STARFIELD?.isCanvasReady) return;
    if (from instanceof Element && !from.getClientRects().length) return;
    const { x, y } = from instanceof Element ? middleOf(from) : from;
    window.STARFIELD.sendRing?.(x, y, inward);
  }

  return { allowed, gentleWaves, ringStars, play, run, whenStill, below, easeOut, whenSeen, count, tick, glide, restingBox, slideIn, whenSettled, fold, fill, strike, ring, spread, burst };
})();
