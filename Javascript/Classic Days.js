// Classic Days: how a day of the calendar looks and opens in the Classic style (Boot.js STYLE; Modern's is Open Day.js). A
// tapped day zooms in where it is, over the days around it, and a tap outside it, its ×, or Escape puts it back. What both
// styles do with a day is in Process Budget.js (THE CALENDAR'S DAYS).

// 1. TOUCH: TWO-FINGER PINCH ON A DAY, AND SWIPING BETWEEN ZOOMED DAYS
// Two fingers on one day pinch, stretch, turn, and move just that day, which settles back when they let go. Two fingers
// on a phone's zoomed day are its own pinch (PINCHING THE ZOOMED DAY, below). Two fingers that start on different days
// (or off the days) zoom the page itself, like anywhere else on it, and so do two on a zoomed day once the page is
// zoomed in (a zoomed day is part of the page, so it zooms with it).

let isTransforming = false;
let targetEl = null;
let startDist = 0, startAngle = 0;
let startCenterX = 0, startCenterY = 0;

// Two fingers: how far apart they are, at what angle, and the point between them
const getDistance = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
const getAngle = (t1, t2) => Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * (180 / Math.PI);
const getCenter = (t1, t2) => ({ x: (t1.clientX + t2.clientX) / 2, y: (t1.clientY + t2.clientY) / 2 });

// A swipe on a zoomed day: at least this far sideways, and mostly sideways. Once the finger has gone DAY_DRAG_START_PX,
// a phone's zoomed day follows it (only a little way, when there's no day that way to slide to).
const DAY_SWIPE_PX = 50;
const DAY_DRAG_START_PX = 12;
const DAY_DRAG_STRETCH = 0.3;
const DAY_SETTLE_MS = 220;
let daySwipe = null; // { cell, x, y, atLeft, atRight, dragging, base, offset } for the finger on a zoomed day

// PINCHING THE ZOOMED DAY: two fingers on a phone's zoomed day (or beside it: its layout covers the screen) that start
// by coming together first squeeze its hours (the calendar entries' times, Fractals.js timesBlock), so more of the day
// fits on the screen, the hour under the fingers staying under them: once they're DAY_SQUEEZE_PINCH as far apart as they
// started, all 24 hours fit. Letting go, the hours grow back to their size. Pinching on past that shrinks the whole day
// with them, moving and turning it too, the way a day that isn't zoomed follows them, and the page behind brightens as it
// shrinks. Let go while it's still at least DAY_PINCH_CLOSE of its size and it grows back, so closing it takes a clearly
// deeper pinch than showing all 24 hours. Smaller than that, the page brightens more, and letting go closes the day (it
// shrinks on back into its spot). A day whose hours fit already (or that has none) skips the squeeze. Fingers that start
// by moving apart change nothing until they come back together (one with no hours to squeeze grows a little). Two fingers
// there are the day's from their first move, never the browser's zoom (markDayPinch): a browser that gets one move
// keeps the whole pinch, zooming the page in once they spread again. On a page that's zoomed in, they're the browser's.
const DAY_PINCH_CLOSE = 0.75;
const DAY_PINCH_STRETCH = 0.3; // Moving apart again after coming together, the day grows only this share as much
const DAY_PINCH_SETTLE_MS = 260;
const DAY_SQUEEZE_PINCH = 0.75; // How far apart the fingers are (of where they started) once all 24 hours fit
// How far the fingers come together or move apart before it's clear whose pinch it is (they settle a little as they land)
const DAY_PINCH_DECIDE_PX = 4;
const DAY_SQUEEZE_ROOM_PX = 48; // Room left above and below the whole day's hours once they fit
// { cell, ids, dist, angle, x, y, cx, cy, base, shrinking (null until the fingers have moved past landing), scale,
// squeeze (see startSqueeze), from ({ x, y, angle }: where the fingers were once the day started to shrink), next (what
// the next frame draws: drawDayPinch), frame }
let dayPinch = null;

const wiredTables = new WeakSet();

// Pinching a day, swiping a zoomed one, and tapping a day to zoom it, on this table (once)
function wireElasticTable(table) {
  if (!table || wiredTables.has(table)) return;
  wiredTables.add(table);

  table.addEventListener('touchstart', (e) => {
    noteDaySwipe(e);
    noteDayPinch(e);
    if (e.touches.length !== 2) return;
    const t1 = e.touches[0];
    const t2 = e.touches[1];
    const cell1 = t1.target.closest('td');
    const cell2 = t2.target.closest('td');
    if (!cell1 || cell1 !== cell2 || !cell1.querySelector('.cell-content') || cell1.classList.contains('is-editing')) return;

    targetEl = cell1.querySelector('.cell-content');
    cell1.style.zIndex = '20';
    targetEl.style.overflow = 'visible';
    isTransforming = true;
    startDist = getDistance(t1, t2);
    startAngle = getAngle(t1, t2);
    const center = getCenter(t1, t2);
    startCenterX = center.x;
    startCenterY = center.y;
    targetEl.style.transition = 'none';
  }, { passive: false });

  table.addEventListener('touchmove', (e) => {
    if (followDaySwipe(e) || followDayPinch(e) || !isTransforming || e.touches.length !== 2) return;
    e.preventDefault();
    const t1 = e.touches[0];
    const t2 = e.touches[1];
    const scale = getDistance(t1, t2) / startDist;
    const rotate = getAngle(t1, t2) - startAngle;
    const center = getCenter(t1, t2);
    targetEl.style.transform = `translate(${center.x - startCenterX}px, ${center.y - startCenterY}px) scale(${scale}) rotate(${rotate}deg)`;
  }, { passive: false });

  table.addEventListener('touchend', (e) => {
    endTransform(e);
    finishDayPinch(e);
    finishDaySwipe(e);
  });
  table.addEventListener('touchcancel', (e) => {
    dropDaySwipe();
    finishDayPinch(e, true);
    endTransform(e);
  });
  table.addEventListener('click', zoomTappedDay);
  // (Safari starts its own pinch before the second finger's touchstart: not on a zoomed day that keeps its pinch)
  const keepGesture = (e) => {
    const cell = activeEditCell;
    if (cell?.classList.contains('ownsPinch') && !cell.classList.contains('isZoomClosing') && cell.contains(e.target)) e.preventDefault();
  };
  table.addEventListener('gesturestart', keepGesture);
  table.addEventListener('gesturechange', keepGesture);
}

// The fingers let go: the day settles back
function endTransform(e) {
  if (!isTransforming || e.touches.length >= 2) return;
  isTransforming = false;
  targetEl.style.transition = '';
  targetEl.style.transform = '';
  targetEl.style.overflow = '';

  const parentTd = targetEl.closest('td');
  if (parentTd) parentTd.style.zIndex = '';
  targetEl = null;
}

// One finger down on the zoomed day: where, and whether its entries (and a page zoomed in with two fingers) are already
// all the way to either side (until they are, a sideways swipe moves them instead of going to another day)
function noteDaySwipe(e) {
  dropDaySwipe();
  const cell = e.touches.length === 1 ? e.target.closest('td') : null;
  if (!cell || cell !== activeEditCell || cell.classList.contains('isZoomClosing')) return;
  const content = cell.querySelector('.cell-content');
  const touch = e.touches[0];
  // (A phone's zoomed day doesn't scroll sideways: its long lines end in "..." instead. Its calendar entries' times do,
  // when more blocks sit side by side than fit: a finger on them scrolls those first.)
  const scroller = e.target.closest('.dayTimesScroll') || (content && getComputedStyle(content).overflowX !== 'hidden' ? content : null);
  const most = scroller ? scroller.scrollWidth - scroller.clientWidth : 0;
  const page = pageAtEdges();
  handOnTouch(e.target);
  daySwipe = { cell, x: touch.clientX, y: touch.clientY, atLeft: page.left && (!scroller || scroller.scrollLeft <= 1), atRight: page.right && (!scroller || scroller.scrollLeft >= most - 1), dragging: false, base: '', offset: 0 };
}

// A line the page draws again under a finger takes the rest of its touch with it (its events go to the line, which isn't on
// the page anymore), so the swipe hears of them from the line itself
function handOnTouch(line) {
  const stop = new AbortController();
  const handOn = (follow, last) => (e) => {
    if (!line.isConnected) follow(e);
    if (last) stop.abort();
  };
  line.addEventListener('touchmove', handOn(followDaySwipe), { passive: false, signal: stop.signal });
  line.addEventListener('touchend', handOn(finishDaySwipe, true), { signal: stop.signal });
  line.addEventListener('touchcancel', handOn(dropDaySwipe, true), { signal: stop.signal });
}

// The finger moving on a phone's zoomed day: once it has gone DAY_DRAG_START_PX, mostly sideways (and the day's lines
// can't scroll that way), the day moves with it, so it's clear a slide to the next day (or the one before) is coming.
// With no day that way, it only gives a little. Says whether the move was a swipe's.
function followDaySwipe(e) {
  const swipe = daySwipe;
  if (!swipe || e.touches.length !== 1) return false;
  if (swipe.cell !== activeEditCell) {
    daySwipe = null; // (Its day closed, or another is zoomed)
    return false;
  }
  const dx = e.touches[0].clientX - swipe.x;
  const dy = e.touches[0].clientY - swipe.y;
  if (!swipe.dragging) {
    // Sideways so far: the move stays the day's (it isn't a scroll)
    if (Math.hypot(dx, dy) < DAY_DRAG_START_PX) {
      if (Math.abs(dx) > Math.abs(dy) && (dx < 0 ? swipe.atRight : swipe.atLeft) && e.cancelable) e.preventDefault();
      return true;
    }
    const sideways = Math.abs(dx) >= Math.abs(dy) * 1.5 && (dx < 0 ? swipe.atRight : swipe.atLeft);
    if (!sideways) {
      daySwipe = null; // A scroll, not a swipe
      return false;
    }
    // (A computer's doubled day, and less motion: no following, the slide just happens when the finger lifts. The move is still
    // the day's: a browser left to scroll with it ends the touch)
    if (!swipe.cell.classList.contains('is-fullZoom') || reducedMotion()) {
      if (e.cancelable) e.preventDefault();
      return true;
    }
    swipe.dragging = true;
    swipe.base = swipe.cell.style.transform;
  }
  if (e.cancelable) e.preventDefault();
  const moved = dx - Math.sign(dx) * DAY_DRAG_START_PX;
  swipe.offset = nextZoomableDay(swipe.cell, dx < 0 ? 1 : -1, true) ? moved : moved * DAY_DRAG_STRETCH;
  swipe.cell.style.transform = `translateX(${swipe.offset}px) ${swipe.base}`;
  return true;
}

// A day that followed the finger, but isn't sliding over, goes back to its place (one that closed is in the weeks already)
function settleDraggedDay(swipe) {
  const cell = swipe.cell;
  if (cell !== activeEditCell) return;
  cell.style.transform = swipe.base;
  if (!cell.animate || !swipe.offset) return;
  cell.animate(
    [{ transform: `translateX(${swipe.offset}px) ${swipe.base}` }, { transform: swipe.base }],
    { duration: DAY_SETTLE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' }
  );
}

// The finger's touch ended without a swipe
function dropDaySwipe() {
  if (daySwipe?.dragging) settleDraggedDay(daySwipe);
  daySwipe = null;
}

// The finger lifted: a swipe left goes to the next day, and a swipe right to the day before. One that only went a
// little way (or came back) leaves the day where it is.
function finishDaySwipe(e) {
  const swipe = daySwipe;
  daySwipe = null;
  if (!swipe || swipe.cell !== activeEditCell || e.touches.length > 0 || !e.changedTouches[0]) return;
  const dx = e.changedTouches[0].clientX - swipe.x;
  const dy = e.changedTouches[0].clientY - swipe.y;
  const step = dx < 0 ? 1 : -1;
  const slides = Math.abs(dx) >= DAY_SWIPE_PX && Math.abs(dx) >= Math.abs(dy) * 1.5 && (dx < 0 ? swipe.atRight : swipe.atLeft);
  if (!swipe.dragging) {
    if (slides) slideToDay(step);
    return;
  }
  if (slides && nextZoomableDay(swipe.cell, step, true)) slideToDay(step, swipe.offset);
  else settleDraggedDay(swipe);
}

// A touch from a list of them by its identifier, or null
function touchById(touches, id) {
  for (let i = 0; i < touches.length; i++) {
    if (touches[i].identifier === id) return touches[i];
  }
  return null;
}

// Two fingers down on a phone's zoomed day (see PINCHING THE ZOOMED DAY): which, how far apart, at what angle, and
// where between them. Whose pinch it is waits for them to move (followDayPinch).
function noteDayPinch(e) {
  if (dayPinch) {
    // A third finger changes nothing while both of its fingers are down. (When they aren't, their lifting never got
    // here, like a finger on a line the page drew again since: the day grows back now.)
    if (touchById(e.touches, dayPinch.ids[0]) && touchById(e.touches, dayPinch.ids[1])) return;
    finishDayPinch(e, true);
  }
  const cell = activeEditCell;
  if (e.touches.length !== 2 || !cell || !cell.classList.contains('is-fullZoom') || cell.classList.contains('isZoomClosing') || pageZoomedIn()) return;
  const t1 = e.touches[0];
  const t2 = e.touches[1];
  if (t1.target.closest?.('td') !== cell || t2.target.closest?.('td') !== cell) return;
  const center = getCenter(t1, t2);
  dayPinch = { cell, ids: [t1.identifier, t2.identifier], dist: Math.max(getDistance(t1, t2), 1), angle: getAngle(t1, t2), x: center.x, y: center.y, cx: 0, cy: 0, base: '', shrinking: null, scale: 1, squeeze: null, from: null, next: null, frame: 0 };
}

// The squeeze a pinch starts with: the day's times (each grid's --hourScale), how much of their height fits on the screen
// (fit, the share they're squeezed to by DAY_SQUEEZE_PINCH), and the share of the way down them the fingers started (at
// is the screen's y there), which stays under the fingers. null when there are no times, or they fit already.
function startSqueeze(pinch) {
  const grids = [...pinch.cell.querySelectorAll('.dayTimesGrid')].filter(grid => grid.getClientRects().length > 0);
  if (grids.length === 0) return null;
  const box = grids[0].getBoundingClientRect();
  const screen = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const fit = Math.max(0.1, (screen - DAY_SQUEEZE_ROOM_PX * 2) / Math.max(box.height, 1));
  if (fit >= 1) return null;
  return { grids, fit, height: box.height, at: pinch.y, share: Math.min(1, Math.max(0, (pinch.y - box.top) / Math.max(box.height, 1))), now: 1 };
}

// The day's hours at SIZE of their own height (1: as they are), the page scrolled so the hour the fingers started on stays
// under them (as far as the page can scroll)
function squeezeHours(squeeze, size) {
  if (size === squeeze.now || (size < 1 && Math.abs(size - squeeze.now) < 0.002)) return; // (Full size always lands)
  squeeze.now = size;
  for (const grid of squeeze.grids) {
    if (size >= 1) grid.style.removeProperty('--hourScale');
    else grid.style.setProperty('--hourScale', String(size));
  }
  const top = squeeze.grids[0].getBoundingClientRect().top;
  const wanted = squeeze.at - squeeze.share * squeeze.height * size;
  if (Math.abs(top - wanted) >= 1) window.scrollBy(0, top - wanted);
}

// Let go while the hours are squeezed: they grow back to their size over DAY_PINCH_SETTLE_MS (each frame of the growing
// is the animation itself), or at once with less motion
function unsqueezeHours(squeeze) {
  const from = squeeze.now;
  if (from >= 1) return;
  if (reducedMotion()) return squeezeHours(squeeze, 1);
  const start = performance.now();
  const grow = (now) => {
    const done = Math.min(1, (now - start) / DAY_PINCH_SETTLE_MS);
    const eased = 1 - (1 - done) ** 3;
    squeezeHours(squeeze, from + (1 - from) * eased);
    if (done < 1 && squeeze.grids[0].isConnected) requestAnimationFrame(grow);
  };
  requestAnimationFrame(grow);
}

// The zoomed day's transform while it's pinched: moved (x, y), turned, and scaled around where the fingers started
const pinchedDay = (pinch, x, y, turn, scale) => `${pinch.base} translate(${x}px, ${y}px) translate(${pinch.cx}px, ${pinch.cy}px) rotate(${turn}deg) scale(${scale}) translate(${-pinch.cx}px, ${-pinch.cy}px)`;

// How much of the page's dimming stays behind a pinched day: less as it shrinks, and much less once letting go
// would close it
const pinchedBackdrop = (scale) => (scale < DAY_PINCH_CLOSE ? 0.25 : 0.55 + 0.45 * Math.min(1, (scale - DAY_PINCH_CLOSE) / (1 - DAY_PINCH_CLOSE)));

// The two fingers moving: every move is the day's, stopped from the first, so the browser never takes the pinch over (a
// browser that gets one move keeps the rest: see PINCHING THE ZOOMED DAY). Once they've come together or moved apart by
// DAY_PINCH_DECIDE_PX (past their landing), the day follows them, even when the browser won't let a move be stopped (a
// finger that landed first had started a scroll: markDayPinch's touch-action keeps the browser from zooming then). What
// the move changes is drawn on the next frame (drawDayPinch), however many moves come before it. Says whether the move
// was the day's.
function followDayPinch(e) {
  const pinch = dayPinch;
  if (!pinch) return false;
  const t1 = touchById(e.touches, pinch.ids[0]);
  const t2 = touchById(e.touches, pinch.ids[1]);
  if (pinch.shrinking === null && (!t1 || !t2 || pinch.cell !== activeEditCell)) {
    dayPinch = null;
    return false;
  }
  if (e.cancelable) e.preventDefault();
  if (!t1 || !t2 || pinch.cell !== activeEditCell) return true; // (Nothing to follow until it ends)
  if (pinch.shrinking === null) {
    if (Math.abs(getDistance(t1, t2) - pinch.dist) < DAY_PINCH_DECIDE_PX) return true; // (Still landing)
    startDayPinch(pinch);
  }
  const apart = Math.max(getDistance(t1, t2) / pinch.dist, 0.05);
  const center = getCenter(t1, t2);
  // First the hours squeeze, all the way by DAY_SQUEEZE_PINCH; the day itself shrinks only past that
  let scale = apart;
  let size = 1;
  if (pinch.squeeze) {
    size = 1 - Math.min(1, Math.max(0, (1 - apart) / (1 - DAY_SQUEEZE_PINCH))) * (1 - pinch.squeeze.fit);
    scale = Math.min(1, apart / DAY_SQUEEZE_PINCH);
  } else if (scale > 1) {
    scale = 1 + (scale - 1) * DAY_PINCH_STRETCH;
  }
  pinch.scale = scale;
  if (pinch.squeeze && scale >= 1) {
    pinch.from = null;
    queueDayPinch(pinch, { size, transform: pinch.base, dim: null });
    return true;
  }
  // (Moved and turned from where the fingers were once it started to shrink. Turned the short way, so growing back turns
  // it back the short way too.)
  if (!pinch.from) pinch.from = pinch.squeeze ? { x: center.x, y: center.y, angle: getAngle(t1, t2) } : { x: pinch.x, y: pinch.y, angle: pinch.angle };
  const turn = ((getAngle(t1, t2) - pinch.from.angle + 540) % 360) - 180;
  queueDayPinch(pinch, { size, transform: pinchedDay(pinch, center.x - pinch.from.x, center.y - pinch.from.y, turn, scale), dim: String(pinchedBackdrop(scale)) });
  return true;
}

// What the pinch's next frame draws (the latest move's: the ones before it are never drawn)
function queueDayPinch(pinch, next) {
  pinch.next = next;
  if (!pinch.frame) pinch.frame = requestAnimationFrame(() => {
    pinch.frame = 0;
    if (pinch.cell === activeEditCell) drawDayPinch(pinch);
  });
}

// The pinched day as its latest move left it: its hours squeezed (with the page scrolled to keep the hour under the
// fingers), the day moved, turned, and shrunk, and the page behind it dimmed that much less
function drawDayPinch(pinch) {
  const next = pinch.next;
  if (!next) return;
  pinch.next = null;
  if (pinch.squeeze) squeezeHours(pinch.squeeze, next.size);
  pinch.cell.style.transform = next.transform;
  if (!zoomBackdrop) return;
  if (next.dim === null) zoomBackdrop.style.removeProperty('opacity');
  else zoomBackdrop.style.opacity = next.dim;
}

// The day's pinch begins: the day stops any growing in, sliding in, or growing back it was still doing, and the
// fingers' starting point is measured from its top left corner (which its transform turns around, see fitZoomedDay).
// The day and the page's dimming each get their own layer while it lasts, so following the fingers draws neither again
// (the dimming covers the whole page).
function startDayPinch(pinch) {
  const cell = pinch.cell;
  for (const animation of cell.getAnimations ? cell.getAnimations() : []) {
    if (!animation.animationName && !animation.transitionProperty) animation.finish();
  }
  pinch.shrinking = true;
  pinch.base = /^\s*none\s*$/.test(cell.style.transform) ? '' : cell.style.transform;
  const box = cell.getBoundingClientRect();
  pinch.cx = pinch.x - box.left;
  pinch.cy = pinch.y - box.top;
  pinch.squeeze = startSqueeze(pinch);
  cell.style.willChange = 'transform';
  if (zoomBackdrop) zoomBackdrop.style.willChange = 'opacity';
}

// A finger lifted (or the browser took the touch away: cancelled, which never closes it). Pinched smaller than
// DAY_PINCH_CLOSE, the day closes; otherwise it grows back to its zoomed size, and the page dims again.
function finishDayPinch(e, cancelled = false) {
  const pinch = dayPinch;
  if (!pinch) return;
  if (!cancelled && touchById(e.touches, pinch.ids[0]) && touchById(e.touches, pinch.ids[1])) return; // (Both still down)
  dayPinch = null;
  if (!pinch.shrinking) return;
  const cell = pinch.cell;
  if (pinch.frame) {
    // (The last move, not drawn yet: it's where the day settles back or closes from)
    cancelAnimationFrame(pinch.frame);
    pinch.frame = 0;
    if (cell === activeEditCell) drawDayPinch(pinch);
  }
  cell.style.removeProperty('will-change');
  if (zoomBackdrop) zoomBackdrop.style.removeProperty('will-change');
  const dim = zoomBackdrop ? zoomBackdrop.style.opacity : '';
  if (zoomBackdrop) zoomBackdrop.style.removeProperty('opacity');
  if (cell !== activeEditCell) {
    if (pinch.squeeze) squeezeHours(pinch.squeeze, 1);
    return; // (Closed some other way meanwhile)
  }
  if (!cancelled && pinch.scale < DAY_PINCH_CLOSE) {
    if (pinch.squeeze) squeezeHours(pinch.squeeze, 1);
    closeZoomedDay();
    return;
  }
  if (pinch.squeeze) unsqueezeHours(pinch.squeeze);
  const pinched = cell.style.transform;
  cell.style.transform = pinch.base;
  if (!cell.animate || reducedMotion()) return;
  const settle = { duration: DAY_PINCH_SETTLE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' };
  cell.animate([{ transform: pinched }, { transform: pinchedDay(pinch, 0, 0, 0, 1) }], settle);
  if (zoomBackdrop && dim) zoomBackdrop.animate([{ opacity: dim }, { opacity: 1 }], settle);
}

// 2. CLICK TO EDIT (PERSISTENT ZOOM)
// A tapped day zooms in over a dimmed page and stays zoomed until its v, or anything outside it, is tapped; its +
// opens New Entry on that day. It's part of the page: it opens where the screen is, then the page can be scrolled
// and pinch-zoomed with it, the way the rest of the page is (on a phone, two fingers on the day are its own pinch
// instead, unless the page was zoomed in already: PINCHING THE ZOOMED DAY). Entries never wrap: a day cuts them off
// at its edge, with "...". On a computer it doubles in size (scaled, see budgetStyle.css), as tall as its lines, its
// entries still cut off at its edge (it moves left when it would run off the screen). On phones (touch screens, and
// narrow or short windows, where a doubled day's words would still be tiny) every day zooms the same: as wide as most
// of the screen, as tall as its lines (more lines than fit scroll), and an entry longer than the screen ends in "..."
// at its edge (tapping it shows it whole). It's laid out at that size (--zoom times its own spacing, its text a bit
// less: --zoomText), not scaled up from the tiny day, so everything in it stays sharp; a scale only runs while it grows
// out of the day and shrinks back into it.

const fullZoomQuery = window.matchMedia("(max-width: 760px), (max-height: 560px), (pointer: coarse)");

let zoomBackdrop = null;
// Where a phone's zoomed day sits on the page: the screen as it was when the day zoomed in ({ x, y: its top left corner,
// in page pixels; width, height: its size, in the page's pixels (the part of the page on the screen, on a page that was
// pinch-zoomed in); layoutWidth: the window's width then; pinch: how far the page was zoomed in then, 1 for not at all }).
// It stays there while the page is scrolled or pinch-zoomed (the day moves and zooms with the page), and sliding to the
// next day keeps it. null until a day zooms.
let zoomAnchor = null;
// A phone's zoomed day: this share of the screen's width (up to ZOOM_MAX_WIDTH pixels); its text this share of what that
// zoom would make it, between ZOOM_TEXT_MIN and ZOOM_TEXT_MAX pixels; at least this share of its width tall; and one
// taller than the screen starts this share of the screen's height from its top (the page scrolls to the rest)
const ZOOM_WIDTH_SHARE = 0.92;
const ZOOM_MAX_WIDTH = 560;
const ZOOM_TEXT_SHARE = 0.82;
const ZOOM_TEXT_MIN = 15;
const ZOOM_TEXT_MAX = 19;
const ZOOM_MIN_HEIGHT_SHARE = 0.3;
const ZOOM_EDGE_SHARE = 0.04;
// What a zoom sets on its day (and closing it takes off). --pinch: how far the page itself was pinch-zoomed in when the day
// opened, which a phone's zoomed day divides its round buttons by, like its words, so they're their own size on the screen.
const ZOOM_PROPERTIES = ['transform', 'transform-origin', '--zoom', '--zoomText', '--pinch', '--dayX', '--dayY', '--dayW', '--dayH', '--viewW', '--viewH'];
// How long a phone's day takes to grow out of its spot, to shrink back into it, and to slide over to the day next to it
const ZOOM_OPEN_MS = 420;
const ZOOM_CLOSE_MS = 320;
const DAY_SLIDE_MS = 340;
const ZOOM_EASING = 'cubic-bezier(0.33, 0, 0.2, 1)';

// A zoomed day's round buttons in its top right corner, for Home's days and History's: ? (its Help, openDayHelp), +
// (New Entry on that day), and × (close). On Home, the day also gets what the calendar shows (cellViewButtons), on the
// same row, between its date and them (first, so the Tab key reaches them in the order they're seen).
function zoomDayButtons() {
  const buttons = document.createDocumentFragment();
  const view = cellViewButtons();
  if (view) buttons.appendChild(view);
  for (const [kind, text, label] of [['cellHelp', '?', 'Zoomed day help'], ['cellAdd', '+', 'New entry on this day'], ['cellClose', '×', 'Close day']]) {
    const button = document.createElement('button');
    button.className = `cell-action-btn ${kind}`;
    button.type = 'button';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    if (kind === 'cellHelp') {
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
    }
    buttons.appendChild(button);
  }
  return buttons;
}

// Zoom a day in (closing any other): doubled on a computer, laid out to fill the screen on a phone.
// animate: false puts it there at once (History zooming a day back in after drawing its days again).
function zoomDay(cell, animate = true) {
  if (activeEditCell) closeZoomedDay();
  // A day tapped again while it was shrinking back stops shrinking
  if (cell.zoomClose) {
    cell.zoomClose.cancel();
    cell.zoomClose = null;
  }
  cell.classList.remove('isZoomClosing');
  window.editingCell = true;
  activeEditCell = cell;
  const place = cell.getBoundingClientRect(); // Where it is before it's doubled
  cell.classList.add('is-editing');
  // Its calendar entries' times go in before it's measured (Fractals.js)
  if (window.Fractals) window.Fractals.dayZoomed(cell);
  updateDayAccess(cell);
  if (!zoomBackdrop) {
    // In the page's own layer, just under the zoomed day (a backdrop in <body> would cover the day too)
    zoomBackdrop = document.createElement('div');
    zoomBackdrop.className = 'dayZoomBackdrop';
    document.getElementById('transitionContainer')?.appendChild(zoomBackdrop);
  }
  zoomBackdrop.classList.add('shown');
  document.documentElement.classList.add('dayZoomed');
  if (!fullZoomQuery.matches) {
    placeCellView(cell);
    keepDoubledDayOnScreen(cell, place);
    window.ScreenLayer?.fitPage();
  } else {
    cell.classList.add('is-fullZoom');
    fitZoomedDay(animate);
  }
  // (It's read out, and the Tab key goes on to its entries; a day drawn again under an open window leaves the focus there.
  // Last, once it's laid out at its new size: focusing it sooner made the browser lay it out once more, in between, which
  // a slow phone felt.)
  if (animate && !document.querySelector('.budgetPanel')) cell.querySelector('.cell-content')?.focus({ preventScroll: true });
}

// immediate: no shrinking back into the day (leaving the page)
function closeZoomedDay(immediate = false) {
  const cell = activeEditCell;
  window.editingCell = false;
  activeEditCell = null;
  zoomAnchor = null;
  daySwipe = null; // (A finger still on it is done with it)
  if (zoomBackdrop) zoomBackdrop.classList.remove('shown');
  document.documentElement.classList.remove('dayZoomed');
  if (!cell) return;
  // (The Tab key carries on from this day)
  if (!immediate && (cell.contains(document.activeElement) || document.activeElement === document.body)) cell.querySelector('.cell-content')?.focus({ preventScroll: true });
  const finish = () => unzoomCell(cell);
  const scale = Number(cell.style.getPropertyValue('--zoom')) || 1;
  if (immediate || !cell.classList.contains('is-fullZoom') || !cell.animate || reducedMotion()) {
    finish();
    return;
  }
  // It shrinks back into its day (still laid out big, scaled down to the day's size), then is the day again.
  // A tap on it meanwhile zooms it right back in (zoomDay), and its entries don't open (Calendar Page.js).
  cell.classList.add('isZoomClosing');
  cell.zoomClose = cell.animate(
    [{ transform: cell.style.transform }, { transform: dayInPlace(cell, scale) }],
    { duration: ZOOM_CLOSE_MS, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' } // Holds the shrunk day until finish puts it back
  );
  cell.zoomClose.onfinish = finish;
}

// A day that was zoomed is just a day again (after it shrank back into its spot, or slid off the screen), unless it
// was zoomed again in the meantime
function unzoomCell(cell) {
  const animation = cell.zoomClose;
  cell.zoomClose = null;
  if (activeEditCell === cell) return;
  const content = cell.querySelector('.cell-content');
  // Straight back to the day: the day's own transform transition (budgetStyle.css) would otherwise slide it in
  // from the middle of the screen, where the zoomed layout was, after it had already shrunk into place
  cell.style.transition = 'none';
  cell.classList.remove('is-editing', 'is-magnified', 'is-fullZoom', 'isZoomClosing', 'cellViewOwnRow', 'dayDateShort', 'ownsPinch');
  updateDayAccess(cell);
  for (const property of ZOOM_PROPERTIES) cell.style.removeProperty(property);
  if (animation) animation.cancel(); // It held its last frame until now (fill: forwards)
  // Its first lines show again (a day that isn't zoomed would keep a zoomed day's scroll, hidden)
  if (content) content.scrollTop = content.scrollLeft = 0;
  void cell.offsetWidth; // Apply that with no transition before turning transitions back on
  cell.style.removeProperty('transition');
  cell.zoomReach = 0;
  window.ScreenLayer?.fitPage(); // (Back to the page's own length, see zoomedDayBottom)
}

// The day step days from a zoomed day (1: the next day, -1: the day before), right across the budget: on the page's
// own table when it has that day, or as a guest (see ONE DAY AFTER ANOTHER) when it doesn't, or null past the budget's
// first or last day. A few days with nothing on them (History's days before the budget started) are passed over. peek:
// only say whether there is one (a finger's drag asks often, and a guest isn't drawn for it).
function nextZoomableDay(from, step, peek = false) {
  const time = from ? dayTime(from) : null;
  if (time === null) return null;
  const table = pageDayTable();
  let date = new Date(time);
  for (let tries = 0; tries < 7; tries++) {
    date = addDays(date, step);
    const own = table ? dayCellOn(table, date) : null;
    if (own) {
      if (own.querySelector('.cell-content')?.childElementCount) return own;
      continue;
    }
    const day = budgetDayAt(date);
    if (!day) return null;
    return peek ? true : guestDayCell(day, from, step);
  }
  return null;
}

// 3. ONE DAY AFTER ANOTHER: HISTORY, THE CALENDAR, AND THE DAYS AFTER IT
// A zoomed day moves on to the day before or after it (a swipe, or the arrow keys) right across what the budget has:
// History's days, the calendar's, and the days after the calendar (as the daily update will fill them in, each with
// its In Bank), whatever five weeks Home's calendar is showing. A day the page's own table doesn't have zooms in as a
// guest: a day of the guest row, seven days laid over the row of the page's table where its days end (each weekday in
// its column), which shows only the one that's zoomed. Its entries open their options the way that day's do (History's
// keep the balances, and the days after the calendar's go into Upcoming once they're changed), its In Bank (a calendar
// day's) is set like Home's, and its + adds an entry on its day.

// A day for the guest row (see above): its weekday's day in the row, with the day drawn in it. near: the zoomed day it
// comes from; when that's one of the page's own days, the row goes over the row of the page's table that the days end
// in, that way (step: 1 after them, -1 before them).
function guestDayCell(day, near, step) {
  let guests = document.querySelector('table.guestDays');
  if (!guests) {
    guests = document.createElement('table');
    guests.className = 'elastic-table guestDays';
    const row = guests.createTBody().insertRow();
    for (let c = 0; c < 7; c++) row.insertCell().appendChild(Object.assign(document.createElement('div'), { className: 'cell-content' }));
    guests.addEventListener('click', zoomedLineTap);
    wireElasticTable(guests);
    document.getElementById('transitionContainer')?.classList.add('hasGuestDays'); // (classic.css)
  }
  const table = pageDayTable();
  if (table && !(near && near.closest('table') === guests)) {
    const card = table.closest('.budgetCard') || table.parentElement;
    if (guests.parentElement !== card) card.appendChild(guests);
    guests.step = step;
    placeGuestRow(guests);
  }
  const td = guests.rows[0].cells[day.date.getDay()];
  fillGuestDay(td, day);
  return td;
}

// Draw a day in its cell: its lines, its + and × (shown once it's zoomed), and its calendar entries (Fractals.js). text: the
// day as its budget stores it.
function drawDay(td, date, text) {
  td.querySelector('.cell-content').replaceChildren(...dayLines(date, text), zoomDayButtons());
  markDay(td, date, text);
  labelDay(td, date, shownDayText(text, date));
  if (window.Fractals) window.Fractals.renderDay(td, date);
}

// The guest row laid over the row of the page's table that its days end in (guests.step: 1 the row they end in, -1 the one
// they start in), its days right over that row's. It stays on the page, unseen, once its day closes, so it's laid again
// when the screen changes size, and its width goes by its card's: a phone turned upright never has a row on it as wide as
// the phone was on its side, which would zoom the page out to fit it.
function placeGuestRow(guests) {
  const table = pageDayTable();
  if (!table || !guests.offsetParent) return; // (Nothing to measure while the calendar isn't showing)
  const days = [...table.querySelectorAll('td')].filter(td => dayTime(td) !== null);
  const edge = days.reduce((best, td) => (!best || (guests.step > 0 ? dayTime(td) > dayTime(best) : dayTime(td) < dayTime(best)) ? td : best), null);
  if (!edge) return;
  const row = edge.closest('tr');
  guests.style.left = '0px';
  guests.style.top = '0px';
  const origin = guests.getBoundingClientRect();
  const to = row.getBoundingClientRect();
  const across = table.getBoundingClientRect();
  const spacing = parseFloat(getComputedStyle(guests).borderSpacing) || 0;
  guests.style.left = `${across.left - origin.left}px`;
  guests.style.top = `${to.top - spacing - origin.top}px`;
  guests.style.width = `calc(100% - ${guests.offsetParent.clientWidth - across.width}px)`;
  guests.style.height = `${to.height + 2 * spacing}px`;
}

// A tap on a zoomed day's entry opens its options (History's keep the balances), and on a calendar day's In Bank
// sets it
function zoomedLineTap(event) {
  const lineEl = event.target.closest('.lineEntry, .lineInBank');
  const td = lineEl && lineEl.closest('td');
  if (!td || !td.classList.contains('is-editing') || td.classList.contains('isZoomClosing') || typeof BudgetUI === 'undefined') return;
  const time = dayTime(td);
  const day = time === null ? null : budgetDayAt(new Date(time));
  if (!day) return;
  if (lineEl.classList.contains('lineInBank')) {
    if (day.kind === 'calendar') BudgetUI.openInBankOptions(lineEl, day.date);
    return;
  }
  const lineIndex = Number(lineEl.dataset.line);
  const line = day.text.split('\n')[lineIndex];
  if (line) BudgetUI.openEntryOptions(lineEl, line, day.date, { lineIndex, inHistory: day.kind === 'history' });
}

// Zoom in on any day of the budget: the page's own, or a guest laid over the end of its table
function zoomBudgetDay(date) {
  const table = pageDayTable();
  const own = table ? dayCellOn(table, date) : null;
  if (own) return zoomDay(own);
  const day = budgetDayAt(date);
  if (!day || !table) return;
  zoomDay(guestDayCell(day, null, date > gridEndDate ? 1 : -1));
}

// After a change, a zoomed guest day shows its day as it is now
function refreshGuestDay() {
  const cell = activeEditCell;
  if (!cell || !cell.closest('table.guestDays')) return;
  const time = dayTime(cell);
  const day = time === null ? null : budgetDayAt(new Date(time));
  if (day) fillGuestDay(cell, day);
  else closeZoomedDay(true);
}

// The zoomed day moves to the next day (step 1) or the day before (-1) on its table. On a phone the zoomed day slides
// off the screen as the next one slides on, each at its own size; on a computer the next one just zooms in. dragged:
// how far a finger had already moved it sideways (followDaySwipe), where both start from.
function slideToDay(step, dragged = 0) {
  const from = activeEditCell;
  const to = nextZoomableDay(from, step);
  if (!to) return;
  daySwipe = null;
  window.Sounds?.play("soft");
  // The focus goes along from the day left, so the new day is read out, and the Tab key goes on to its entries (Enter on
  // the day left would zoom it back in)
  const focusFollows = from.contains(document.activeElement) || document.activeElement === document.body;
  const zoomNext = () => {
    zoomDay(to, false);
    if (focusFollows) to.querySelector('.cell-content')?.focus({ preventScroll: true });
  };
  if (!from.classList.contains('is-fullZoom') || !from.animate || reducedMotion()) {
    zoomNext();
    return;
  }
  const leaving = from.style.transform.replace(/^translateX\([^)]*\)\s*/, ''); // (Without a finger's drag)
  activeEditCell = null; // So zoomDay leaves it zoomed while it slides away
  zoomNext();
  const arriving = to.style.transform;
  // The page's width (a zoomed day is laid out across it, see fitZoomedDay)
  const width = document.documentElement.clientWidth || window.innerWidth;
  to.animate(
    [{ transform: `translateX(${step * width + dragged}px) ${arriving}` }, { transform: arriving }],
    { duration: DAY_SLIDE_MS, easing: ZOOM_EASING }
  );
  from.classList.add('isZoomClosing'); // Its entries don't open while it goes (Calendar Page.js)
  from.style.transform = leaving;
  from.zoomClose = from.animate(
    [{ transform: `translateX(${dragged}px) ${leaving}` }, { transform: `translateX(${-step * width}px) ${leaving}` }],
    { duration: DAY_SLIDE_MS, easing: ZOOM_EASING, fill: 'forwards' }
  );
  from.zoomClose.onfinish = () => unzoomCell(from);
}

// On a zoomed day, the left and right arrow keys go to the day before and the next day, and Escape closes it (not while
// typing, or with a panel open)
document.addEventListener('keydown', (e) => {
  if (activeEditCell && e.key === 'Escape' && !document.querySelector('.budgetPanel, .datePicker, .timePicker')) {
    closeZoomedDay();
    return;
  }
  if (!activeEditCell || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.budgetPanel, .helpView:not([hidden])')) return;
  e.preventDefault();
  slideToDay(e.key === 'ArrowRight' ? 1 : -1);
});

// A zoomed day goes back to normal when the page is left (so Back never shows it still zoomed)
window.FloatingWindows?.closeOnPageExit(() => closeZoomedDay(true));

// A phone's zoomed layout shrunk so its day sits right over the day in the table (where a zoom grows from and
// shrinks back to): scaled by 1 / --zoom, and moved by where the day is in its scrolled area
function dayInPlace(cell, scale) {
  const content = cell.querySelector('.cell-content');
  const x = (cell.zoomBox ? cell.zoomBox.x : 0) - (content ? content.scrollLeft : 0);
  const y = (cell.zoomBox ? cell.zoomBox.y : 0) - (content ? content.scrollTop : 0);
  return `translate(${-x / scale}px, ${-y / scale}px) scale(${1 / scale})`;
}

// How wide a day's widest line is at its own size, with the day's padding on both sides (0 for no lines)
function widestDayLine(content) {
  const padding = parseFloat(getComputedStyle(content).paddingRight) || 0;
  let widest = 0;
  for (const line of content.children) {
    if (!line.classList.contains('cell-action-btn') && !line.classList.contains('cellView')) widest = Math.max(widest, line.offsetWidth);
  }
  return widest > 0 ? widest + 2 * padding : 0;
}

// How tall a day's lines are together, as they're laid out now (the ones it shows: not its v, or History's big date
// once it's zoomed), to the fraction of a pixel
function dayLinesHeight(content) {
  let height = 0;
  for (const line of content.children) {
    if (!line.classList.contains('cell-action-btn') && !line.classList.contains('cellView') && line.getClientRects().length > 0) height += line.getBoundingClientRect().height;
  }
  return height;
}

// A computer's zoomed day too narrow for its date beside its view buttons (cellViewButtons: the date line would end in
// "...", in a window under about 1,250 pixels wide, or a tall one) gives them a row of their own, the round buttons'
// row, with the date under them (classic.css .cellViewOwnRow). A day with only the round buttons (Quick Calendar's) has its
// day of the week short when all of it would reach them, as beside a date with its year, and its date under them if even
// that would
function placeCellView(cell) {
  cell.classList.remove('cellViewOwnRow', 'dayDateShort');
  const date = cell.querySelector('.cell-content > .lineDate');
  if (!date) return;
  if (cell.querySelector('.cellView')) {
    if (date.scrollWidth > date.clientWidth + 1) cell.classList.add('cellViewOwnRow');
    return;
  }
  const help = cell.querySelector('.cellHelp');
  const reaches = () => {
    const words = document.createRange();
    words.selectNodeContents(date);
    return !!help && words.getBoundingClientRect().right > help.getBoundingClientRect().left - 2;
  };
  if (reaches()) cell.classList.add('dayDateShort');
  if (reaches()) cell.classList.add('cellViewOwnRow');
}

// On a computer the day doubles where it is (budgetStyle.css). When it (or its widest line) would run off the right
// side of the window, it moves left just enough (but never off the left side). place: where it is, not doubled.
function keepDoubledDayOnScreen(cell, place) {
  const content = cell.querySelector('.cell-content');
  if (!content) return;
  const zoom = parseFloat(getComputedStyle(cell).getPropertyValue('--zoom')) || 1;
  const originX = parseFloat(getComputedStyle(cell).transformOrigin) || 0;
  const left = place.left - originX * (zoom - 1);
  const right = left + Math.max(place.width, widestDayLine(content)) * zoom;
  const margin = place.width * 0.1;
  const viewWidth = document.documentElement.clientWidth || window.innerWidth;
  const shift = Math.min(right - (viewWidth - margin), left - margin);
  if (shift > 0) cell.style.transform = `translateX(${-shift}px) scale(${zoom})`;
}

// How far down the page the zoomed day reaches (page pixels; 0 with none), so the page is at least that long while it's
// open (Layout.js fitPageToWindows): the page cuts off anything past its end, which a long day on a short page (like the
// Quick Calendar page's) would otherwise run into. A phone's reaches as far as its content (zoomReach, from fitZoomedDay);
// a computer's, doubled from its middle, as far as its lines go. One shrinking back still counts until it's back.
function zoomedDayBottom() {
  let bottom = 0;
  for (const cell of document.querySelectorAll('.elastic-table td.is-editing')) {
    const content = cell.querySelector('.cell-content');
    if (!content) continue;
    if (cell.classList.contains('is-fullZoom')) {
      bottom = Math.max(bottom, cell.zoomReach || 0);
      continue;
    }
    const box = cell.getBoundingClientRect();
    const zoom = parseFloat(getComputedStyle(cell).getPropertyValue('--zoom')) || 1;
    const middle = box.top + box.height / 2 + window.scrollY;
    bottom = Math.max(bottom, middle + zoom * (content.offsetHeight - cell.offsetHeight / 2));
  }
  return bottom;
}

// Lay a phone's zoomed day out: how big (--zoom, and --zoomText for its text) and where. Every day of a table zooms the
// same (they're all one size): ZOOM_WIDTH_SHARE of the screen's width (up to ZOOM_MAX_WIDTH), with its text
// ZOOM_TEXT_SHARE of what that zoom would make it (ZOOM_TEXT_MIN to ZOOM_TEXT_MAX pixels). It's as tall as its lines, laid
// out at that size (at a day's tiny size, text doesn't shrink evenly), at least ZOOM_MIN_HEIGHT_SHARE of its width, and
// centered on the screen; one taller than the screen starts near its top and runs past its bottom, and the page scrolls
// to the rest (it's part of the page). Its content is as big as the screen (or as the day, when that's taller), from
// the screen's top left corner, and draws the day itself (budgetStyle.css) at --dayX, --dayY, --dayW by --dayH; a line
// that would run off the screen ends in "..." instead. Measured at its own size (which nothing draws in between), then
// moved there. On a page that's still pinch-zoomed in (a browser that didn't zoom it back out, see unzoomPage), it's laid
// out on the part of the page that's on the screen instead, at the screen's size (its text too), so all of it is in
// view, in the middle of the screen (pinching back out shows it smaller, as part of the page). It goes where the screen
// was when it zoomed in (zoomAnchor), so it stays put on the page when the page scrolls or zooms. animate: it grows out
// of the day (opening); without, it just moves (when the window resizes, or the day's entries change).
function fitZoomedDay(animate = false) {
  const cell = activeEditCell;
  if (!cell || !cell.classList.contains('is-fullZoom')) return;
  const content = cell.querySelector('.cell-content');
  if (!content) return;
  cell.style.transform = 'none';
  cell.style.setProperty('--zoom', '1');
  cell.style.setProperty('--zoomText', '1');
  const box = cell.getBoundingClientRect();
  const textSize = parseFloat(getComputedStyle(content).fontSize) || 1;
  if (!zoomAnchor) {
    const view = window.visualViewport;
    const layoutWidth = document.documentElement.clientWidth || window.innerWidth;
    if (pageZoomedIn()) {
      // (The part of the page on the screen, in page pixels, and how far the page is zoomed in)
      zoomAnchor = { x: view.pageLeft, y: view.pageTop, width: view.width, height: view.height, layoutWidth, pinch: view.scale };
    } else {
      zoomAnchor = { x: window.scrollX, y: window.scrollY, width: layoutWidth, height: view ? view.height : window.innerHeight, layoutWidth, pinch: 1 };
    }
  }
  const { width: viewWidth, height: viewHeight } = zoomAnchor;
  // (Sizes in screen pixels are that many page pixels over the page's zoom)
  const pinch = zoomAnchor.pinch || 1;
  const width = Math.min(viewWidth * ZOOM_WIDTH_SHARE, ZOOM_MAX_WIDTH / pinch);
  const scale = width / box.width;
  const textScale = Math.min(Math.max(textSize * scale * ZOOM_TEXT_SHARE, ZOOM_TEXT_MIN / pinch), ZOOM_TEXT_MAX / pinch) / textSize;
  cell.style.setProperty('--zoom', String(scale));
  cell.style.setProperty('--zoomText', String(textScale));
  cell.style.setProperty('--pinch', String(pinch));
  markDayPinch(cell);
  const padding = parseFloat(getComputedStyle(content).paddingRight) || 0;
  const linesHeight = dayLinesHeight(content) + 2 * padding;
  const left = (viewWidth - width) / 2;
  const edge = viewHeight * ZOOM_EDGE_SHARE;
  let contentHeight = viewHeight;
  // The day's box, over: how much taller than its lines (its view buttons' own row)
  const placeDay = (over = 0) => {
    const height = Math.max(linesHeight + over, width * ZOOM_MIN_HEIGHT_SHARE);
    const top = height + 2 * edge <= viewHeight ? (viewHeight - height) / 2 : edge;
    contentHeight = Math.max(viewHeight, top + height + edge);
    cell.zoomBox = { x: left, y: top, width, height };
    for (const [name, pixels] of [['--dayX', left], ['--dayY', top], ['--dayW', width], ['--dayH', height], ['--viewW', viewWidth], ['--viewH', contentHeight]]) {
      cell.style.setProperty(name, `${pixels}px`);
    }
  };
  cell.classList.remove('dayDateShort', 'cellViewOwnRow');
  placeDay();
  // (A date that doesn't fit beside the day's buttons with its day of the week in full has it short, "Thu":
  // classic.css .dayDateShort. On the narrowest phones that doesn't fit beside the buttons either: the view buttons, on a
  // day that has them, get the left of the round buttons' row, and the date the row under it, as on a narrow computer
  // window's day, placeCellView)
  const date = content.querySelector(':scope > .lineDate');
  const tooWide = () => !!date && date.scrollWidth > date.clientWidth + 1;
  if (tooWide()) cell.classList.add('dayDateShort');
  if (tooWide()) {
    cell.classList.remove('dayDateShort');
    cell.classList.add('cellViewOwnRow');
    if (tooWide()) cell.classList.add('dayDateShort');
    placeDay(parseFloat(getComputedStyle(date).marginTop) || 0);
  }
  // (Its content's bottom on the page: the page grows to it, see zoomedDayBottom)
  cell.zoomReach = zoomAnchor.y + contentHeight;
  window.ScreenLayer?.fitPage();
  cell.style.transformOrigin = '0 0';
  // (From where the day is on the page to where the screen was)
  const moved = `translate(${zoomAnchor.x - (box.left + window.scrollX)}px, ${zoomAnchor.y - (box.top + window.scrollY)}px)`;
  cell.style.transform = moved;
  if (animate && cell.animate && !reducedMotion()) {
    cell.animate(
      [{ transform: dayInPlace(cell, scale) }, { transform: moved }],
      { duration: ZOOM_OPEN_MS, easing: ZOOM_EASING }
    );
  }
}

let refitFrame = 0;
// Lay the zoomed day out again on the next frame (once, however often it's asked). While it's still growing or sliding
// in, that waits until it's in place: measured mid-animation, it would be measured at the animation's size.
const refitZoomedDay = () => {
  cancelAnimationFrame(refitFrame);
  refitFrame = requestAnimationFrame(() => {
    const moving = activeEditCell?.getAnimations?.().find(animation => animation.playState === 'running');
    if (moving) moving.finished.then(refitZoomedDay, () => {});
    else {
      fitZoomedDay(false);
      window.ScreenLayer?.fitPage(); // (A computer's doubled day may have grown or shrunk with its lines)
    }
  });
};
// (A window that changes width, like a phone turned sideways, lays it out again for the screen it has now. Scrolling or
// pinch-zooming the page moves and zooms it with the page instead; so does a height change alone, which a phone's
// browser makes as its toolbar slides away while the page scrolls.)
window.addEventListener('resize', () => {
  const width = document.documentElement.clientWidth || window.innerWidth;
  const sameWidth = !!activeEditCell && !!zoomAnchor && Math.abs(zoomAnchor.layoutWidth - width) < 1;
  const guests = sameWidth ? null : document.querySelector('table.guestDays');
  if (guests) placeGuestRow(guests);
  if (!activeEditCell || sameWidth) return;
  zoomAnchor = null;
  refitZoomedDay();
});
// A day tapped while the page was still sliding in was measured on the move
document.getElementById('transitionContainer')?.addEventListener('transitionend', (e) => {
  if (activeEditCell && e.target === e.currentTarget) refitZoomedDay();
});
// After the page redraws it (a guest day draws itself again first, see ONE DAY AFTER ANOTHER)
document.addEventListener('budget:updated', () => {
  if (!activeEditCell) return;
  refreshGuestDay();
  if (activeEditCell) refitZoomedDay();
});

// A tap on a table: its day zooms in, a zoomed day's × closes it (and a window waiting for a day to be tapped), and its
// + opens New Entry on that day (Budget UI.js). On a page that's pinch-zoomed in, the day is laid out on the part of the
// page on the screen (fitZoomedDay), so it never lands off the screen, and the page zooms back out behind it where the
// browser lets a page do that (followPageUnzoom).
function zoomTappedDay(e) {
  const action = e.target.closest('.cell-action-btn');
  if (action) {
    e.stopPropagation();
    const cell = action.closest('td');
    if (action.classList.contains('cellHelp')) {
      if (cell === activeEditCell) openDayHelp(action, cell);
    } else if (!action.classList.contains('cellAdd')) {
      if (typeof BudgetUI !== 'undefined') BudgetUI.closeWaitingPanel();
      closeZoomedDay();
    } else if (cell === activeEditCell && typeof BudgetUI !== 'undefined' && dayTime(cell) !== null) BudgetUI.openNewEntry(action, { date: new Date(dayTime(cell)) });
    return;
  }

  const cell = e.target.closest('td');
  if (!cell || activeEditCell === cell || !cell.querySelector('.cell-content > :not(.loading)')) return; // (Not one still loading)
  // The tap that zooms a day (or zooms one back while it shrinks) doesn't also open the entry or In Bank under it
  // (Calendar Page.js listens on the same table)
  e.stopImmediatePropagation();
  if (pageUnzooming) return;
  zoomDay(cell);
  if (pageZoomedIn()) followPageUnzoom(cell);
}

// A day zoomed in on a page that's pinch-zoomed in opens at once, fitting the screen, and the page zooms back out to its
// normal size behind it (where the browser lets it, see unzoomPage). As the page's zoom changes, the day is laid out again
// for the screen it's on, so it stays the same size on the screen the whole time, and ends up laid out for a page at its
// normal size.
function followPageUnzoom(cell) {
  const view = window.visualViewport;
  if (!view) return;
  pageUnzooming = true;
  const fitAgain = () => {
    if (activeEditCell !== cell) return;
    zoomAnchor = null;
    for (const animation of cell.getAnimations ? cell.getAnimations() : []) {
      if (!animation.animationName && !animation.transitionProperty) animation.finish();
    }
    fitZoomedDay(false);
  };
  view.addEventListener('resize', fitAgain);
  unzoomPage().then(() => {
    view.removeEventListener('resize', fitAgain);
    pageUnzooming = false;
    if (activeEditCell === cell && Math.abs((zoomAnchor?.pinch || 1) - (view.scale || 1)) > 0.01) fitAgain();
  });
}

// Is the page pinch-zoomed in?
const pageZoomedIn = () => (window.visualViewport?.scale ?? 1) > 1.01;
let pageUnzooming = false;

// Two fingers on a phone's zoomed day are its own pinch (PINCHING THE ZOOMED DAY), so the browser is told not to zoom
// the page from them (ownsPinch, budgetStyle.css), unless the page is zoomed in already: that pinch stays the browser's
function markDayPinch(cell) {
  cell.classList.toggle('ownsPinch', cell.classList.contains('is-fullZoom') && !pageZoomedIn());
}
window.visualViewport?.addEventListener('resize', () => {
  if (activeEditCell) markDayPinch(activeEditCell);
});

// The page zooms back out to its normal size: for a moment its viewport can't be zoomed past its normal size, which
// browsers that allow it (like Chrome on Android) take as zooming it back out, and then it can be zoomed again. The
// browser only sees that as it draws the page, and a phone still laying out the day just zoomed can take a while to
// draw, so the wait for it starts two frames later: UNZOOM_START_MS for it to start zooming out (a browser that leaves
// it never does). It also only acts on it when the page's own size changes, which zooming a day does on some pages and
// not on others, so the page is a pixel taller until then. Once it has, the page waits for the rest, however slowly it goes, until it's back
// at its normal size or hasn't moved for UNZOOM_STILL_MS. UNZOOM_MAX_MS at most, in case no frame is drawn at all (the
// app put away). Put back any sooner, the browser leaves the page zoomed, or zoomed partway.
const UNZOOM_START_MS = 450;
const UNZOOM_STILL_MS = 300;
const UNZOOM_MAX_MS = 2500;
function unzoomPage() {
  const view = window.visualViewport;
  const meta = document.querySelector('meta[name="viewport"]');
  if (!view || !meta || !pageZoomedIn()) return Promise.resolve();
  const content = meta.getAttribute('content') || '';
  const margin = document.body.style.marginBottom;
  const started = performance.now();
  return new Promise((resolve) => {
    let timer = 0;
    let done = false;
    let moving = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      view.removeEventListener('resize', check);
      meta.setAttribute('content', content);
      document.body.style.marginBottom = margin;
      // (Then a frame for the page to lay itself out at its new size)
      requestAnimationFrame(() => resolve());
    };
    const waitFor = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(finish, Math.max(0, Math.min(ms, started + UNZOOM_MAX_MS - performance.now())));
    };
    // It's zooming out: wait for the rest
    const check = () => {
      if (!pageZoomedIn()) return finish();
      moving = true;
      waitFor(UNZOOM_STILL_MS);
    };
    view.addEventListener('resize', check);
    meta.setAttribute('content', `${content}, maximum-scale=1`);
    document.body.style.marginBottom = `${(parseFloat(getComputedStyle(document.body).marginBottom) || 0) + 1}px`;
    waitFor(UNZOOM_MAX_MS);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!done && !moving) waitFor(UNZOOM_START_MS);
    }));
  });
}

wireElasticTable(document.querySelector('.elastic-table')); // Home's calendar (History wires its own)

document.addEventListener('click', (e) => {
  if (!window.editingCell || !activeEditCell) return;
  if (activeEditCell.contains(e.target) && !missesZoomedDay(e)) return;
  if (e.target.closest('.budgetPanel, .datePicker, .timePicker')) return; // Working in an entry's panel (or its pickers) keeps its day zoomed
  if (e.target.closest('.helpView, .helpBackdrop')) return; // (And so does reading its Help)
  closeZoomedDay();
});

// A tap on a phone's zoomed day that lands beside the day itself: its content is as big as the screen, but only
// the day, its lines, and its v keep it open
function missesZoomedDay(e) {
  const cell = activeEditCell;
  const content = cell.querySelector('.cell-content');
  if (!cell.classList.contains('is-fullZoom') || e.target !== content || !cell.zoomBox) return false;
  const area = content.getBoundingClientRect();
  const x = e.clientX - area.left - cell.zoomBox.x;
  const y = e.clientY - area.top - cell.zoomBox.y;
  return x < 0 || y < 0 || x > cell.zoomBox.width || y > cell.zoomBox.height;
}

// 4. PC MOUSE GLIDE & MAGNIFYING GLASS

let isMouseDown = false;
let magnifyDelay = null;

window.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse') return;

  isMouseDown = false;
  clearTimeout(magnifyDelay); // Clear timer on release

  document.querySelectorAll('.elastic-table td.is-magnified').forEach(cell => {
    cell.classList.remove('is-magnified');
  });
});

document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.pointerType !== 'mouse') return;
  if (e.target.closest('.cell-action-btn, .cellView')) return;

  const cell = e.target.closest('.elastic-table td');
  if (!cell) return;

  e.preventDefault();
  isMouseDown = true;

  // Delay of 150ms prevents jittering on a fast click. A zoomed day is already as big as it gets: magnified, its lines
  // would double again (or a phone-sized window's would cover twice the screen) under a slow click.
  magnifyDelay = setTimeout(() => {
    if (isMouseDown && !cell.classList.contains('is-editing')) cell.classList.add('is-magnified');
  }, 150);
});

document.addEventListener('pointerover', (e) => {
  if (!isMouseDown || e.pointerType !== 'mouse') return;
  const cell = e.target.closest('.elastic-table td');
  if (!cell || cell.classList.contains('is-editing')) return;
  cell.classList.add('is-magnified');
});

document.addEventListener('pointerout', (e) => {
  if (e.pointerType !== 'mouse') return;
  const cell = e.target.closest('.elastic-table td');
  if (!cell) return;

  if (!cell.contains(e.relatedTarget)) {
    cell.classList.remove('is-magnified');
  }
});
