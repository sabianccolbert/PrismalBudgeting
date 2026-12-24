// Layout + page transitions for Prismal Planning.
// This file owns navigation animations, bfcache hygiene, touch-safe tap handling, the screen layer floating
// windows live in, floating Help, the footer, and signing out. Starfield is treated as a "passenger" that we
// freeze/save during transitions.

/*======================================================================
 *  MENU
 *----------------------------------------------------------------------
 *  1) GLOBAL STATE + HELPERS
 *     - Transition guard flags
 *     - Timer hygiene for bfcache
 *     - Starfield freeze/save hooks
 *     - The screen layer (floating windows stay on the visible screen)
 *     - Slide timing (read from the CSS)
 *     - Which way pages slide
 *     - Navigation type detection
 *     - Referrer analysis for back button behavior (menu vs homepage vs internal)
 *
 *  2) SCROLL OWNERSHIP (DOCUMENT IS SCROLLER)
 *     - Helpers to lock/unlock document scroll
 *
 *  3) PAGE LOAD (SLIDE-IN + BACK BUTTON)
 *     - Trigger slide-in (on load, or sooner if something is slow to load)
 *     - Decide back button visibility + stored back URL
 *
 *  4) BACK/FORWARD CACHE (PAGESHOW)
 *     - Repair state after bfcache restores
 *
 *  5) TRANSITION NAVIGATION (SLIDE-OUT THEN LEAVE)
 *     - Animate out, the way slideWay picks (a tab's glow slides to the tab that was tapped)
 *     - Load the next page meanwhile (prefetch)
 *     - Freeze+save near the end
 *     - Navigate on transitionend (with timeout fallback)
 *
 *  6) LINKS (CLICK + TOUCH TAP VS SWIPE), SIGNING OUT, HELP, MISSING IMAGES
 *     - One click listener for every link (ones added later too)
 *     - Swipe-to-scroll remains native
 *====================================================================*/


/*======================================================================
 * #region 1) GLOBAL STATE + HELPERS
 *====================================================================*/

/* GROUP: Transition guard flag */
// Track whether a transition is currently running.
// This prevents double clicks/taps from stacking multiple navigations.
let IS_TRANSITION_ACTIVE = false; // True while slide-out is in progress

/* GROUP: Starfield alias */
// Create a short alias to the STARFIELD namespace.
// Used only for freeze/save/resizing helpers.
var S = window.STARFIELD; // Local pointer to global STARFIELD (may be null on some pages)

/* GROUP: A slide out's pending finish */
// bfcache can bring a page back while its slide out was still waiting to finish, so each slide out has its own number,
// and one whose number isn't the latest anymore never navigates.
let SLIDE_OUT_RUN = 0;
let STILL_HERE = null;                       // { timer, onVisibility } while a page that slid out waits to be gone
const LEAVE_SAVE_WAIT_MS = 8000;             // The longest leaving waits for a change's save (afterSaves)

/* GROUP: Timer hygiene */
// Let go of a slide out's pending finish (it won't navigate now), and of the wait for a page that slid out to be gone.
// Prevents "ghost navigations" after bfcache restores.
function clearPendingTransitionTimers() {
  SLIDE_OUT_RUN++;
  stopWaitingToBeGone();
}

/* GROUP: Starfield freeze + save */
// Freeze starfield motion and persist the latest state.
// Called when leaving or backgrounding so the canvas doesn't drift while hidden.
function freezeAndSaveStarfield() {
  S = window.STARFIELD; // Re-alias in case Setup loads after this file on some pages
  if (!S) return;

  if (typeof S.setFrozen === "function") S.setFrozen(true);

  if (typeof S.saveStarfieldToStorage === "function") {
    S.saveStarfieldToStorage();
  }
}

/* GROUP: The screen layer */
// Floating windows (panels, Search, Help, the date picker) live in one layer over the part of the page that's on the
// screen, at its normal size: the browser's visual viewport, which moves and shrinks when the page is pinch-zoomed or a
// phone's keyboard is up. (position: fixed on its own sticks to the page's full-size layout viewport instead, which
// left them in odd spots then.) The layer's own pixels are the screen's, so a window opens at its own size however the
// page is zoomed. While nothing is open in it, it follows the visual viewport (placeScreenLayer). Once a window opens,
// the layer stays put on the page instead (pinned: part of the page, where the screen was), so the page can be scrolled
// and pinch-zoomed with the window in it, the way the rest of the page is; when the last one closes, it follows the
// screen again. A pinned layer changes only with the page's width, like a phone turned on its side (turnPinnedLayer).
// Notes, the idle sign-out's countdown, and the version badge are in a second layer that always follows the screen
// (NOTE_LAYER), so they're always in sight. The layers' own boxes are hidden, only what's in them shows (the screen
// layer's only while no window is open, and the note layer's while nothing in it takes taps: stylesheet.css), and the
// notes are in a list with no size of its own (NOTE_LIST), the Messages region a screen reader lists.
const SCREEN_LAYER = document.createElement("div");
SCREEN_LAYER.id = "screenLayer";
const NOTE_LAYER = document.createElement("div");
NOTE_LAYER.id = "noteLayer";
const NOTE_LIST = document.createElement("div");
NOTE_LIST.className = "noteList";
NOTE_LAYER.append(NOTE_LIST);
document.body.append(SCREEN_LAYER, NOTE_LAYER);
// (Boot.js added the version badge before this ran)
const VERSION_BADGE = document.getElementById("versionBadge");
if (VERSION_BADGE) NOTE_LIST.appendChild(VERSION_BADGE);
let SCREEN = { x: 0, y: 0, width: 0, height: 0, scale: 1 }; // Where the screen is (page pixels) and its size (its own)
const SCREEN_LISTENERS = new Set();
let SCREEN_FRAME = 0;
let SCREEN_PINNED = false; // A window is open: the layer stays put on the page
// Where it's pinned: its corner on the page, its width, the page's zoom then (the layer's own pixels to one of the
// page's, however the page is zoomed since), and the page's width
let PINNED = { left: 0, top: 0, width: 0, scale: 1, across: 0 };

// Put a layer over the visual viewport (fixed, or PAGE: pinned to the page where the screen is). Pinned, it's placed
// with left and top instead of moved, and scaled only when the page is zoomed: Safari places a window's sticky ×
// (.panelCorner, Help's .helpClose) as if a moved layer were still at the page's top, so the × sat at the window's
// bottom, or scrolled away with it, instead of following down it.
function coverScreen(LAYER, PAGE = false) {
  const VIEW = window.visualViewport;
  const X = PAGE ? (VIEW ? VIEW.pageLeft : window.scrollX) : SCREEN.x;
  const Y = PAGE ? (VIEW ? VIEW.pageTop : window.scrollY) : SCREEN.y;
  LAYER.style.width = `${SCREEN.width}px`;
  LAYER.style.height = `${SCREEN.height}px`;
  LAYER.style.left = PAGE ? `${X}px` : "";
  LAYER.style.top = PAGE ? `${Y}px` : "";
  LAYER.style.transform = PAGE
    ? (SCREEN.scale === 1 ? "" : `scale(${1 / SCREEN.scale})`)
    : `translate(${X}px, ${Y}px) scale(${1 / SCREEN.scale})`;
}

// Follow the visual viewport (and tell what's in the screen layer that the screen moved, unless it's pinned)
function placeScreenLayer(FORCE = false) {
  SCREEN_FRAME = 0;
  const VIEW = window.visualViewport;
  const SCALE = VIEW && VIEW.scale > 0 ? VIEW.scale : 1;
  const NEXT = VIEW
    ? { x: VIEW.offsetLeft, y: VIEW.offsetTop, width: VIEW.width * SCALE, height: VIEW.height * SCALE, scale: SCALE }
    : { x: 0, y: 0, width: document.documentElement.clientWidth, height: window.innerHeight, scale: 1 };
  if (!FORCE && Object.keys(NEXT).every(KEY => Math.abs(NEXT[KEY] - SCREEN[KEY]) < 0.01)) return;
  SCREEN = NEXT;
  coverScreen(NOTE_LAYER);
  if (!SCREEN_PINNED) coverScreen(SCREEN_LAYER);
  else if (!turnPinnedLayer()) return;
  SCREEN_LISTENERS.forEach((LISTENER) => {
    try { LISTENER(); } catch (ERROR) { console.warn("Couldn't follow the screen:", ERROR); }
  });
}

// The top of the screen, down the page
function screenTop() {
  return window.visualViewport ? window.visualViewport.pageTop : window.scrollY;
}

// The page changed width under a pinned layer (a phone turned on its side or back, a computer's window made narrower or
// wider): the layer takes the screen's new size, so its windows are laid out for it instead of hanging off its side. It
// stays as far down the page as it was, unless that leaves its windows off the screen (the page under it was laid out
// again too). A height change alone, like a phone's keyboard or its toolbar sliding away, changes nothing. Returns
// whether the width changed.
function turnPinnedLayer() {
  const ACROSS = document.documentElement.clientWidth;
  // (The screen's own width can come a moment after the page's. A few pixels are only a zoom's rounding)
  if (Math.abs(ACROSS - PINNED.across) < 1 && Math.abs(SCREEN.width - PINNED.width) < 4) return false;
  PINNED.across = ACROSS;
  PINNED.width = SCREEN.width;
  PINNED.left = Math.max(0, Math.min(PINNED.left, ACROSS - SCREEN.width / PINNED.scale));
  SCREEN_LAYER.style.width = `${SCREEN.width}px`;
  SCREEN_LAYER.style.height = `${SCREEN.height}px`;
  SCREEN_LAYER.style.left = `${PINNED.left}px`;
  const TOP = screenTop() - window.scrollY; // (The screen's, in the page's viewport, where the boxes below are)
  const BOTTOM = TOP + SCREEN.height / SCREEN.scale;
  const BOXES = [...SCREEN_LAYER.children].map(CHILD => CHILD.getBoundingClientRect()).filter(BOX => BOX.height > 0);
  if (BOXES.length && !BOXES.some(BOX => BOX.bottom > TOP && BOX.top < BOTTOM)) {
    PINNED.top = screenTop();
    SCREEN_LAYER.style.top = `${PINNED.top}px`;
  }
  fitPageSoon();
  return true;
}

// Once per frame, however often the screen moves
function queueScreenLayer() {
  if (!SCREEN_FRAME) SCREEN_FRAME = requestAnimationFrame(() => placeScreenLayer());
}

// Is a window in the screen layer (shown, or still shrinking away)?
function windowOpen() {
  return [...SCREEN_LAYER.children].some(CHILD => !CHILD.hidden && CHILD.getClientRects().length > 0);
}

// The layer pins itself to the page (where the screen is) as a window opens, and follows the screen again once none is
// left
function pinScreenLayer() {
  const PIN = windowOpen();
  if (PIN === SCREEN_PINNED) return;
  SCREEN_PINNED = PIN;
  SCREEN_LAYER.classList.toggle("isPinned", PIN);
  // (Its place first: following the screen again, it's put back over it right here)
  if (PIN) PINNED = { left: window.visualViewport ? window.visualViewport.pageLeft : window.scrollX, top: screenTop(), width: 0, scale: 1, across: document.documentElement.clientWidth };
  placeScreenLayer(true);
  if (!PIN) return;
  PINNED.width = SCREEN.width;
  PINNED.scale = SCREEN.scale;
  coverScreen(SCREEN_LAYER, true);
}

/* GROUP: A window or a zoomed day longer than the page */
// A window that runs past the page's bottom (a long Help over a short page, or a tall list opened near the end of one)
// makes the page longer, with a little room under it, so the page scrolls all the way to the window's bottom (a window
// is part of the page while it's open). It's measured once it has zoomed open (while it grows out of its button, its box
// is still small) and again whenever its size changes, and the page goes back to its own length once no window is open.
// A zoomed day does the same (Process Budget.js zoomedDayBottom, which asks with ScreenLayer.fitPage): the page cuts off
// whatever reaches past its end (#transitionContainer), so a long day near the end of a short page, like the Quick
// Calendar page's, would otherwise stop there.
const WINDOW_ROOM = 16; // Pixels of page under the lowest window
let PAGE_FIT_FRAME = 0;
const WINDOW_SIZES = typeof ResizeObserver === "function" ? new ResizeObserver(() => fitPageSoon()) : null;
const SIZED_WINDOWS = new WeakSet();

// Once per frame, however many changes ask
function fitPageSoon() {
  if (!PAGE_FIT_FRAME) PAGE_FIT_FRAME = requestAnimationFrame(fitPageToWindows);
}

// The page is at least as long as its lowest open window (and its room under it)
function fitPageToWindows() {
  PAGE_FIT_FRAME = 0;
  let LOWEST = 0;
  if (SCREEN_PINNED) {
    for (const WINDOW of SCREEN_LAYER.children) {
      if (WINDOW.hidden || !WINDOW.getClientRects().length) continue;
      const ZOOM = WINDOW.zoomAnimation;
      if (ZOOM && ZOOM.playState === "running") {
        ZOOM.finished.then(fitPageSoon, fitPageSoon); // (Its box is the zoom's until it's done)
        return;
      }
      if (WINDOW_SIZES && !SIZED_WINDOWS.has(WINDOW)) {
        SIZED_WINDOWS.add(WINDOW);
        WINDOW_SIZES.observe(WINDOW);
      }
      LOWEST = Math.max(LOWEST, WINDOW.getBoundingClientRect().bottom + window.scrollY);
    }
  }
  if (typeof zoomedDayBottom === "function") LOWEST = Math.max(LOWEST, zoomedDayBottom());
  const HEIGHT = LOWEST ? `max(100vh, ${Math.ceil(LOWEST + WINDOW_ROOM)}px)` : "";
  if (document.body.style.minHeight !== HEIGHT) document.body.style.minHeight = HEIGHT;
}

new MutationObserver((RECORDS) => {
  // Whether a window is open changes only with a window itself (one coming or going, or its hidden or class changing):
  // asking after every change inside one (a search's results drawn, a list typed into) made the browser lay the whole
  // page out right then, in the middle of whatever was drawing it
  if (RECORDS.some(RECORD => (RECORD.type === "childList" ? RECORD.target === SCREEN_LAYER : RECORD.target.parentNode === SCREEN_LAYER))) pinScreenLayer();
  // (A window that's gone isn't measured anymore)
  RECORDS.forEach(RECORD => RECORD.removedNodes.forEach((NODE) => {
    if (WINDOW_SIZES && SIZED_WINDOWS.has(NODE)) {
      SIZED_WINDOWS.delete(NODE);
      WINDOW_SIZES.unobserve(NODE);
    }
  }));
  fitPageSoon();
}).observe(SCREEN_LAYER, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });

placeScreenLayer(true);
window.visualViewport?.addEventListener("resize", queueScreenLayer);
window.visualViewport?.addEventListener("scroll", queueScreenLayer);
window.addEventListener("resize", queueScreenLayer);

window.ScreenLayer = {
  element: SCREEN_LAYER,
  // Notes (toasts) and other notices that always stay in sight
  notes: NOTE_LIST,
  // The page's zoom when the layer was placed (1 when it isn't pinch-zoomed): a page pixel is this many of the layer's
  scale: () => (SCREEN_PINNED ? PINNED.scale : SCREEN.scale),
  // The screen's size, and how far down the layer it is now (a pinned layer's page may have been scrolled since), in the
  // layer's own pixels
  size: () => ({ top: SCREEN_PINNED ? (screenTop() - PINNED.top) * PINNED.scale : 0, width: SCREEN.width, height: SCREEN.height }),
  // Where an element is, in the layer's own pixels: { left, top, right, bottom, width, height } (from where the layer is
  // now, which a pinned layer's scroll moves)
  rectOf(EL) {
    const BOX = EL.getBoundingClientRect();
    const LAYER = SCREEN_LAYER.getBoundingClientRect();
    const SCALE = this.scale();
    const LEFT = (BOX.left - LAYER.left) * SCALE;
    const TOP = (BOX.top - LAYER.top) * SCALE;
    return { left: LEFT, top: TOP, right: LEFT + BOX.width * SCALE, bottom: TOP + BOX.height * SCALE, width: BOX.width * SCALE, height: BOX.height * SCALE };
  },
  // LISTENER runs after the screen moved or changed size while the layer follows it (the page was zoomed or scrolled
  // while zoomed, or a keyboard came up), or a pinned layer's page changed width, so something placed by its box can be
  // placed again
  onChange(LISTENER) {
    SCREEN_LISTENERS.add(LISTENER);
  },
  // The page measured again for how long it has to be (the next frame): a zoomed day opened, moved, or closed
  fitPage: () => fitPageSoon()
};

/* GROUP: Floating windows (Help, panels, search boxes) */
// They zoom out of the button that opened them, and back into it when they close (Budget UI.js's panels do
// the same). Each one also closes the moment the page is left, so the browser's Back button (which can
// bring a page back exactly as it was left) never shows one still open.
const PAGE_EXIT_CLOSERS = new Set();

// Less motion, please? (The device asks, or Settings' Reduced Motion switch for animations is on: Boot.js)
function prefersReducedMotion() {
  return window.lessMotion();
}

// Where the window would sit as its button: its corner on the button's corner, shrunk to the button's size. (A window in
// the screen layer moves in the layer's own pixels, which are a page pixel times the page's zoom.)
function zoomedToButton(EL, BUTTON) {
  const FROM = BUTTON.getBoundingClientRect();
  const TO = EL.getBoundingClientRect();
  const UNZOOM = SCREEN_LAYER.contains(EL) ? SCREEN.scale : 1;
  const SCALE_X = Math.max(FROM.width / (TO.width || 1), 0.05);
  const SCALE_Y = Math.max(FROM.height / (TO.height || 1), 0.05);
  return `translate(${(FROM.left - TO.left) * UNZOOM}px, ${(FROM.top - TO.top) * UNZOOM}px) scale(${SCALE_X}, ${SCALE_Y})`;
}

// Can EL zoom out of BUTTON? (animations work, the button is on the page, and motion is allowed)
function canZoom(EL, BUTTON) {
  return !!(EL.animate && BUTTON && BUTTON.isConnected && BUTTON.getClientRects().length && !prefersReducedMotion());
}

window.FloatingWindows = {
  // EL has just been shown: on the part of the page that's on the screen now, it grows out of BUTTON. (The screen layer
  // stays where its first window opened, and the page may have been scrolled since: --SCREEN_DOWN is how far, which a
  // large window's, Help's, and Search's top count from. A small one is placed by its button: Budget UI.js positionNear.)
  zoomOpen(EL, BUTTON) {
    EL.style.setProperty("--SCREEN_DOWN", `${window.ScreenLayer.size().top}px`);
    if (EL.zoomAnimation) EL.zoomAnimation.cancel();
    EL.zoomAnimation = null;
    if (!canZoom(EL, BUTTON)) return;
    EL.zoomAnimation = EL.animate([
      { transformOrigin: "0 0", transform: zoomedToButton(EL, BUTTON), opacity: 0.35 },
      { transformOrigin: "0 0", transform: "none", opacity: 1 }
    ], { duration: 320, easing: "cubic-bezier(0.25, 0.8, 0.25, 1)" });
  },
  // EL shrinks back into BUTTON, then HIDE() hides it (right away when it can't zoom)
  zoomClose(EL, BUTTON, HIDE) {
    if (EL.zoomAnimation) EL.zoomAnimation.cancel();
    EL.zoomAnimation = null;
    if (!canZoom(EL, BUTTON) || !EL.getClientRects().length) {
      HIDE();
      return;
    }
    const ANIMATION = EL.animate([
      { transformOrigin: "0 0", transform: "none", opacity: 1 },
      { transformOrigin: "0 0", transform: zoomedToButton(EL, BUTTON), opacity: 0 }
    ], { duration: 200, easing: "ease-in", fill: "forwards" });
    EL.zoomAnimation = ANIMATION;
    ANIMATION.onfinish = () => {
      if (EL.zoomAnimation !== ANIMATION) return; // Opened again in the meantime
      EL.zoomAnimation = null;
      HIDE();
      ANIMATION.cancel(); // Back to normal for the next time it opens
    };
  },
  // CLOSE() closes a window right away (no animation) when the page is left
  closeOnPageExit(CLOSE) {
    PAGE_EXIT_CLOSERS.add(CLOSE);
  }
};

/* GROUP: Leave/return lifecycle */
// pagehide fires for real navigations and for bfcache entries.
// This is the most reliable "we are leaving" hook across browsers.
function closeFloatingWindows() {
  PAGE_EXIT_CLOSERS.forEach((CLOSE) => {
    try { CLOSE(); } catch (ERROR) { console.warn("Couldn't close a floating window:", ERROR); }
  });
}

window.addEventListener("pagehide", () => {
  clearPendingTransitionTimers();
  freezeAndSaveStarfield();
  window.BackLayers?.leaving();
  closeFloatingWindows();
});

/* GROUP: Backgrounding + tab switching */
// visibilitychange helps on mobile where pagehide may not fire immediately.
document.addEventListener("visibilitychange", () => {
  S = window.STARFIELD;
  if (!S) return;

  if (document.visibilityState === "hidden") {
    freezeAndSaveStarfield();
  } else if (document.visibilityState === "visible") {
    if (typeof S.setFrozen === "function") S.setFrozen(false);
  }
});

/* GROUP: A home screen icon's app stays where it was left, then comes back to its icon's page */
// A Quick Budget, Quick Calendar, Quick Lists, or Snapshot icon on a phone's home screen opens as an app of its own
// (the page's meta tags), on its icon's page (its key in the address, ICON_PAGE). Its buttons can go on to the budget
// (signing in first). Left on another page, the app stays there while it's away less than APP_AWAY_MS (15 minutes, when
// an idle sign-in ends), and after that goes back to its icon's page. The icon's page is kept in the app's session
// storage (QUICK_APP_KEY); leaving the app hides its page without leaving it by a link, so the time it was hidden is
// kept too (APP_LEFT_KEY, taken off when a link or the app itself leaves the page, pagehide). A phone that closed the
// app while it was away opens it on its icon's page again: so where it was left, and when, are kept on the device too
// (APP_PLACE_KEY: { home, page, at }, gone with signing out), and the icon's page goes back there inside the 15
// minutes while it's still signed in. A sign-in that can't stay takes it to its icon's page as well, never to the login
// page: Boot.js for a page opened signed out or with its sign-in over (signedOutPlace), and signedOutToIconPage for one
// that ends while a page is open. The login page is only for signing in from the icon's page (its Home, and its sign-in
// buttons: ICON_SIGN_IN_KEY, kept from the icon's page leaving until a page opens signed in) and for Logout and Sign Out
// Everywhere, and the app goes back to its icon's page from there after 15 minutes away too. Only in an app opened from
// the home screen (in a browser's tab, a page stays where it was left). The login page is never kept as where the app
// was left, as a passkey's or a password's sheet can come and go while signing in. Brought back from another page,
// Quick Budget's Back goes to it (QUICK_RETURN_KEY, see showQuickBack); opened fresh from the icon, it has none.
const QUICK_APP_KEY = "prismal_testing_quick_app";
const APP_LEFT_KEY = "prismal_testing_app_left";
const QUICK_RETURN_KEY = "prismal_testing_quick_return";
const APP_PLACE_KEY = "prismal_testing_app_place";
const ICON_SIGN_IN_KEY = "prismal_testing_icon_signin";
// A sign-in lasts while it's used: 15 minutes without a tap, key, or scroll signs it out (Session.js)
const IDLE_SIGN_OUT_MS = 15 * 60 * 1000;
const APP_AWAY_MS = IDLE_SIGN_OUT_MS;
const RUNNING_AS_APP = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
const readSession = (KEY) => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const writeSession = (KEY, VALUE) => {
  try {
    if (VALUE === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, VALUE);
  } catch {}
};
// This page's address as an icon's own page (Quick Budget's, Quick Calendar's, Quick Lists', or a Snapshot icon's, with
// its key), or null
const ICON_PAGE = (() => {
  const KEY = new URLSearchParams(location.search).get("key");
  const FILE = { quick: "quick.html", quickcal: "quickcal.html", quicklists: "quicklists.html", snapshot: "snapshot.html" }[window.PAGE];
  return KEY && FILE ? `/${FILE}?key=${encodeURIComponent(KEY)}` : null;
})();

// Where the app was left (the page, and when), kept on the device for an app the phone closed meanwhile
function keepAppPlace() {
  const HOME = readSession(QUICK_APP_KEY);
  if (!HOME || ICON_PAGE || window.PAGE === "login") return;
  try { localStorage.setItem(APP_PLACE_KEY, JSON.stringify({ home: HOME, page: location.pathname + location.search + location.hash, at: Date.now() })); } catch {}
}

// Takes off the place kept for this icon's app. Where another icon's app shares this storage (a computer's app windows
// do), that app's place stays while it's from the last APP_AWAY_MS.
function dropAppPlace(home) {
  try {
    let PLACE = null;
    try { PLACE = JSON.parse(localStorage.getItem(APP_PLACE_KEY)); } catch {}
    if (PLACE?.home && PLACE.home !== home && Date.now() - Number(PLACE.at) < APP_AWAY_MS) return;
    localStorage.removeItem(APP_PLACE_KEY);
  } catch {}
}

// The page this icon's app was left on in the last APP_AWAY_MS (or null), taken off as it's read. Signed out meanwhile,
// or with the sign-in over, it stays on the icon's page (that page would only come back here).
function takeAppPlace(home) {
  let PLACE = null;
  try { PLACE = JSON.parse(localStorage.getItem(APP_PLACE_KEY)); } catch {}
  dropAppPlace(home);
  if (PLACE?.home !== home || typeof PLACE.page !== "string" || !PLACE.page.startsWith("/") || PLACE.page.startsWith("//")) return null;
  if (PLACE.page.startsWith("/login") || !(Date.now() - Number(PLACE.at) < APP_AWAY_MS) || !signedInNow()) return null;
  return PLACE.page;
}

// Back to the icon's page the app opened on, once it's been away from another page, the login page too, for
// APP_AWAY_MS (and has nothing unsaved). AT_LOAD: the page is only opening (the phone had closed it), so it hasn't slid
// in and goes at once, as this file is still loading (transitionTo needs what's declared further down).
function backToQuickEntry(AT_LOAD = false) {
  const LEFT = Number(readSession(APP_LEFT_KEY));
  writeSession(APP_LEFT_KEY, null);
  const QUICK = readSession(QUICK_APP_KEY);
  if (!QUICK || !LEFT || Date.now() - LEFT < APP_AWAY_MS || ICON_PAGE || hasChangesToSave()) return;
  dropAppPlace(QUICK);
  writeSession(QUICK_RETURN_KEY, location.pathname + location.search + location.hash);
  if (!AT_LOAD && typeof window.transitionTo === "function") window.transitionTo(QUICK, true);
  else location.replace(QUICK);
}

// Quick Budget's Back, once the app went back to it from another page: it goes to that page (signing in again first, like
// any page, if that time has passed). It's read once, so Quick Budget opened again later starts without it.
function showQuickBack() {
  const BACK = document.getElementById("quickBack");
  const RETURN = readSession(QUICK_RETURN_KEY);
  writeSession(QUICK_RETURN_KEY, null);
  if (!BACK || !RETURN || !RETURN.startsWith("/") || RETURN.startsWith("//")) return;
  BACK.href = RETURN;
  BACK.hidden = false;
}

// A sign-in that ended while a page was open in a home screen icon's app (left 15 minutes idle, or ended by the server
// or another window: Session.js, signedOutElsewhere) takes the app back to its icon's page, sliding right like any
// sign-out, instead of to the login page (Boot.js signedOutPlace, as for a page opened signed out). The page it was on
// is kept, so Quick Budget's Back (QUICK_RETURN_KEY) and signing in again (prismal_return_to, Login.js returnPath) come
// back to it. Logout and Sign Out Everywhere, chosen on the page, still go to the login page, as does a sign-in from
// the icon's page that didn't take, and everything outside an icon's app. Returns whether it went
// (window.SIGNED_OUT_TO_ICON then, so the budget's loading doesn't send the page to the login page after it).
function signedOutToIconPage() {
  const QUICK = typeof window.signedOutPlace === "function" ? window.signedOutPlace() : "/login.html";
  if (QUICK === "/login.html" || ICON_PAGE || window.PAGE === "login") return false;
  const HERE = location.pathname + location.search + location.hash;
  writeSession(QUICK_APP_KEY, QUICK);
  writeSession(APP_LEFT_KEY, null);
  writeSession(QUICK_RETURN_KEY, HERE);
  writeSession("prismal_return_to", HERE);
  dropAppPlace(QUICK);
  window.SIGNED_OUT_TO_ICON = true;
  if (typeof window.transitionTo === "function") window.transitionTo(QUICK, true, "right");
  else location.replace(QUICK);
  return true;
}
window.signedOutToIconPage = signedOutToIconPage;

if (RUNNING_AS_APP) {
  if (ICON_PAGE) {
    // (Its key is all it needs.) Opened fresh by the phone, inside the 15 minutes after it was left on another page: back
    // to that page. Otherwise a page it goes on to from here (its Home, signing in, the budget) is on the way to signing
    // in, so that page's sign-in not taking goes to the login page, not back here (ICON_SIGN_IN_KEY); it's taken off as
    // this page shows again.
    const FRESH = !readSession(QUICK_APP_KEY);
    writeSession(QUICK_APP_KEY, ICON_PAGE);
    writeSession(ICON_SIGN_IN_KEY, null);
    const PLACE = FRESH ? takeAppPlace(ICON_PAGE) : null;
    if (PLACE) location.replace(PLACE);
    else {
      dropAppPlace(ICON_PAGE);
      onDOMReady(showQuickBack);
      window.addEventListener("pagehide", () => writeSession(ICON_SIGN_IN_KEY, "1"));
      window.addEventListener("pageshow", () => writeSession(ICON_SIGN_IN_KEY, null));
    }
  } else if (readSession(QUICK_APP_KEY)) {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        writeSession(APP_LEFT_KEY, String(Date.now()));
        keepAppPlace();
      } else backToQuickEntry();
    });
    window.addEventListener("pagehide", () => {
      writeSession(APP_LEFT_KEY, null);
      keepAppPlace();
    });
    // (Opened again on this page: the phone had closed the page while the app was away)
    onDOMReady(() => backToQuickEntry(true));
  }
}

/* GROUP: The "Add This Page To Your Home Screen" card closes */
// (Quick Budget's, Quick Calendar's, and Snapshot's, each a .setupCard.) Its Done button closes it, the page an icon opens
// never shows it (see each page's script: it's on the home screen already), and a page brought back by Back or Forward
// whose address doesn't ask for it anymore (setup=1 comes off as it's shown) closes it.
function closeSetupCard(CARD) {
  if (!CARD) return;
  CARD.hidden = true;
  document.querySelectorAll(`[aria-controls="${CARD.id}"]`).forEach(BUTTON => BUTTON.setAttribute("aria-expanded", "false"));
}
document.addEventListener("click", (EVENT) => {
  const DONE = EVENT.target.closest?.(".setupDone");
  if (DONE) closeSetupCard(DONE.closest(".setupCard"));
});
window.addEventListener("pageshow", (EVENT) => {
  if (EVENT.persisted && !new URLSearchParams(location.search).has("setup")) document.querySelectorAll(".setupCard").forEach(closeSetupCard);
});
// A phone's home screen shortcut can open its page in the browser tab it was added from (Android's Chrome brings that
// same tab back, the card still showing, and not as an app, so the page can't tell it's on the home screen). Leaving
// the page and coming back to it once its card shows means the steps were followed, so the card closes then. (A menu or
// a sheet over the page while adding, like Chrome's Add to Home screen or Safari's Share, doesn't leave it.)
let SETUP_LEFT = false;
document.addEventListener("visibilitychange", () => {
  const SHOWING = [...document.querySelectorAll(".setupCard")].filter(CARD => !CARD.hidden);
  if (document.visibilityState === "hidden") SETUP_LEFT = SHOWING.length > 0;
  else if (SETUP_LEFT) {
    SETUP_LEFT = false;
    SHOWING.forEach(closeSetupCard);
  }
});
window.matchMedia?.("(display-mode: standalone)").addEventListener?.("change", (EVENT) => {
  if (EVENT.matches) document.querySelectorAll(".setupCard").forEach(closeSetupCard);
});

/* GROUP: DOM helpers */
// Get the transition wrapper element.
// This container receives slide-in/out classes in CSS.
const getTransitionContainer = () => document.getElementById("transitionContainer");

/* GROUP: Waiting for something on the screen to finish */
const ANIMATION_CATCH_MS = 1000; // How long past its own end an animation's finished message is waited for (see below)

// Resolves once an element's animations and transitions (with subtree, its children's too) have finished, from each
// one's own finished message, never a guess at how long it takes: a wait elsewhere on the site starts what comes next
// from this. One cancelled or cut short (the element left the page, or another change replaced it) counts as done,
// since it isn't running anymore, and none at all is done already. One that repeats forever (a glow), or is paused,
// isn't waited for. Call it after the change that starts them (it reads the styles first, so they've started by then).
// One whose finished message never comes (a browser that drops it) is caught a moment past the end the animation itself
// says it has (ANIMATION_CATCH_MS), so what comes next never waits forever.
function whenAnimationsDone(ELEMENT, { subtree = false } = {}) {
  if (!ELEMENT || typeof ELEMENT.getAnimations !== "function") return Promise.resolve();
  const RUNNING = ELEMENT.getAnimations({ subtree }).filter((ANIMATION) => {
    if (ANIMATION.playState !== "running") return false;
    const TIMING = ANIMATION.effect && typeof ANIMATION.effect.getComputedTiming === "function" ? ANIMATION.effect.getComputedTiming() : null;
    return !TIMING || Number.isFinite(TIMING.endTime);
  });
  if (RUNNING.length === 0) return Promise.resolve();
  // (How long the longest still has to run, by its own timing)
  const LEFT_MS = Math.max(0, ...RUNNING.map((ANIMATION) => {
    const TIMING = ANIMATION.effect && typeof ANIMATION.effect.getComputedTiming === "function" ? ANIMATION.effect.getComputedTiming() : null;
    return TIMING ? ((Number(TIMING.endTime) || 0) - (Number(ANIMATION.currentTime) || 0)) / Math.abs(ANIMATION.playbackRate || 1) : 0;
  }));
  const FINISHED = Promise.all(RUNNING.map(ANIMATION => ANIMATION.finished.catch(() => null)));
  return Promise.race([FINISHED, new Promise(DONE => setTimeout(DONE, LEFT_MS + ANIMATION_CATCH_MS))]).then(() => undefined);
}

const CLASS_PLAYS = new WeakMap(); // An element -> Map: a class -> its latest play's number (playClassOnce)

// Play a class's one-time animation on an element (from its start again, when it's playing already: a glow, a flash,
// a section growing in), and take the class off once the animation says it's done. A newer play of the same class
// keeps it on (the older one's end is its cut short). subtree: the animation is on what's inside the element.
function playClassOnce(ELEMENT, CLASS_NAME, { subtree = false } = {}) {
  if (!ELEMENT) return Promise.resolve();
  if (!CLASS_PLAYS.has(ELEMENT)) CLASS_PLAYS.set(ELEMENT, new Map());
  const PLAYS = CLASS_PLAYS.get(ELEMENT);
  const PLAY = (PLAYS.get(CLASS_NAME) || 0) + 1;
  PLAYS.set(CLASS_NAME, PLAY);
  ELEMENT.classList.remove(CLASS_NAME);
  void ELEMENT.offsetWidth; // (Its start again)
  ELEMENT.classList.add(CLASS_NAME);
  return whenAnimationsDone(ELEMENT, { subtree }).then(() => {
    if (PLAYS.get(CLASS_NAME) === PLAY) ELEMENT.classList.remove(CLASS_NAME);
  });
}

/* GROUP: Slide timing */
// How long the container's slide takes, straight from the CSS (stylesheet.css section 10), so the two
// never disagree. 0 when there's no slide (reduced motion), and then nothing waits for one. Between the
// budget's four pages only the page under the header and the tabs slides (TAB_SLIDE), so that's what's timed.
function getSlideDurationSeconds(TAB_SLIDE = document.documentElement.classList.contains("tabSlide")) {
  const CONTAINER = getTransitionContainer();
  if (!CONTAINER) return 0;
  if (!TAB_SLIDE) return parseFloat(getComputedStyle(CONTAINER).transitionDuration) || 0;
  // (The parts only get their transition once they start sliding)
  if (prefersReducedMotion()) return 0;
  return (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--SLIDE_DURATION")) || 0) + cardFollowSeconds();
}

// How much later the cards under the top one start sliding in on the budget's four pages (html.cardsFollow, Boot.js)
function cardFollowSeconds() {
  if (!document.documentElement.classList.contains("cardsFollow")) return 0;
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--CARD_FOLLOW")) || 0;
}

// The first part of the page that slides between the budget's four pages (stylesheet.css section 10), of the ones
// showing: a hidden one (like Home's front page, for anyone signed in) never slides, so the page would leave at once
function firstSlidingPart() {
  return [...document.querySelectorAll("#transitionContainer > main > :not(.pageTop), #transitionContainer .pageTop > :not(.pageTabs)")]
    .find(PART => PART.getClientRects().length > 0) || null;
}

// How far into its time a slide out has the page out of sight: with the CSS's ease-in-out, it has gone 95% of the way
// by then, past the screen's edge (it slides 110% of the screen)
const OUT_OF_SIGHT = 0.85;

// The classes for each way (stylesheet.css section 10): html's while a page slides in (Boot.js adds them), and the
// container's while it slides out (down and out needs none)
const SLIDE_IN_CLASSES = ["tabSlide", "fromRight", "fromLeft", "fromTop"];
const SLIDE_OUT_CLASSES = { left: "toLeft", right: "toRight", up: "toTop" };

/* GROUP: Which way pages slide */
// Pages slide as if they sat side by side: the Menu and its pages to the right of the budget (going there slides left,
// coming back slides right; Settings is one of them), Quick Budget and the Privacy Policy to its left (going there slides
// right, leaving slides left), and Snapshot above it all (it slides down into view, and back up to leave). Signing in slides left and
// signing out slides right, as if the login page sat to the left of the budget (and to the right of the front page,
// so Sign In there slides left too). Between the budget's four pages, only what's under their tabs slides. The page
// that opens slides in the same way the last one slid out (Boot.js reads the note transitionTo leaves).
// (The tabs are Home and the account's three: Boot.js TAB_PAGES, and TABS below; the Menu's pages are the rest)
const BUDGET_TABS = Array.isArray(window.TAB_PAGES) ? [...window.TAB_PAGES] : ["home", "recipes", "lists", "bob"];
const MENU_PAGES = ["menu", ...(window.TAB_CHOICES || ["recipes", "lists", "bob", "recurring", "accounts", "spreadsheets", "calculator", "payments", "logs", "business", "taxes", "settings"]).filter(PAGE => !BUDGET_TABS.includes(PAGE))];
const SIDE_PAGES = ["quick", "quickcal", "quicklists", "privacy"];

// The way from page FROM to page TO: "left", "right", "up", "down", "tab", or null (anything else: the page slides
// down and out, and the next one up into view)
function slideWay(FROM, TO) {
  const SIGNED_IN = !!readStored("prismal_jwt");
  if (!FROM || !TO || FROM === TO) return null;
  if (TO === "snapshot") return "down";
  if (FROM === "snapshot") return "up";
  if (SIDE_PAGES.includes(TO)) return "right";
  if (SIDE_PAGES.includes(FROM)) return "left";
  if (FROM === "login") return SIGNED_IN ? "left" : TO === "home" ? "right" : null;
  if (TO === "login") return FROM === "home" && !SIGNED_IN ? "left" : null;
  if (MENU_PAGES.includes(TO) && (FROM === "menu" || !MENU_PAGES.includes(FROM))) return "left";
  if (MENU_PAGES.includes(FROM)) return "right";
  if (BUDGET_TABS.includes(FROM) && BUDGET_TABS.includes(TO) && SIGNED_IN) return "tab";
  return null;
}

// Which of the site's pages an address is (Boot.js pageKeyOf), or null for another site's
function pageOf(ADDRESS) {
  try {
    const TARGET = new URL(ADDRESS, location.href);
    if (TARGET.origin !== location.origin || typeof window.pageKeyOf !== "function") return null;
    return window.pageKeyOf(TARGET.pathname);
  } catch {
    return null;
  }
}

/* GROUP: Navigation type detection */
// Detect whether this page was restored via back/forward (often bfcache).
// We use this to repair state when a user returns without a full reload.
function isBackForwardNavigation(EVENT) {
  if (EVENT?.persisted) return true;

  try {
    return performance?.getEntriesByType?.("navigation")?.[0]?.type === "back_forward";
  } catch {
    return false;
  }
}

/* GROUP: The page that opened this one */
// Its address ("" for none). A page the site loaded again gives itself as the one that opened it, so each page's is kept
// for the tab, and Back still leads to the page before it.
const CAME_FROM_KEY = "prismal_testing_came_from"; // { "/testing/how-it-works.html": the page that opened it, ... }
const CAME_FROM = (() => {
  try {
    const KEPT = JSON.parse(readSession(CAME_FROM_KEY)) || {};
    const OPENER = document.referrer ? new URL(document.referrer) : null;
    if (OPENER && OPENER.origin === location.origin && OPENER.pathname === location.pathname) return String(KEPT[location.pathname] || "");
    KEPT[location.pathname] = document.referrer;
    writeSession(CAME_FROM_KEY, JSON.stringify(KEPT));
  } catch {}
  return document.referrer;
})();

/* GROUP: Referrer analysis */
// Determine whether the referrer is internal, and whether it was the Menu page or the Homepage.
// This controls whether certain back buttons should appear and what "back" should mean.
function getReferrerInfo() {
  const REFERRER = CAME_FROM;

  let IS_INTERNAL_REFERRER = false; // True if referrer is same-origin
  let CAME_FROM_MENU_PAGE = false;  // True if referrer path matches /menu
  let CAME_FROM_HOME_PAGE = false;  // True if referrer path matches homepage (/ or /index.html)
  let CAME_FROM_LOGIN_PAGE = false; // True if referrer path matches the login page

  if (!REFERRER) return { REFERRER, IS_INTERNAL_REFERRER, CAME_FROM_MENU_PAGE, CAME_FROM_HOME_PAGE, CAME_FROM_LOGIN_PAGE };

  try {
    const REFERRER_URL = new URL(REFERRER);
    IS_INTERNAL_REFERRER = REFERRER_URL.origin === location.origin;

    const REFERRER_PATH = REFERRER_URL.pathname.toLowerCase();

    CAME_FROM_MENU_PAGE =
      REFERRER_PATH === "/testing/menu" ||
      REFERRER_PATH === "/testing/menu/" ||
      REFERRER_PATH.endsWith("/testing/menu/index.html");

    CAME_FROM_HOME_PAGE =
      REFERRER_PATH === "/testing/" ||
      REFERRER_PATH === "/testing" ||
      REFERRER_PATH === "/testing/index.html" ||
      REFERRER_PATH === "/testing/index.htm";

    CAME_FROM_LOGIN_PAGE =
      REFERRER_PATH === "/login" ||
      REFERRER_PATH === "/login/" ||
      REFERRER_PATH === "/login.html" ||
      REFERRER_PATH === "/login.htm";
  } catch {}

  return { REFERRER, IS_INTERNAL_REFERRER, CAME_FROM_MENU_PAGE, CAME_FROM_HOME_PAGE, CAME_FROM_LOGIN_PAGE };
}

// Storage can be blocked (the browser's cookies and site data setting); these never throw
function readStored(KEY) {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

// On standby with signing in with Apple, Google, or Microsoft (Login.js): this tab's own random value for it (the API's
// signin.js), made once and kept for the tab, so a sign-in it started can only be finished in it
/*
function signInBrowser() {
  let value = null;
  try { value = sessionStorage.getItem("prismal_signin_browser"); } catch {}
  if (value && /^[A-Za-z0-9_-]{43}$/.test(value)) return value;
  const BYTES = crypto.getRandomValues(new Uint8Array(32));
  value = btoa(String.fromCharCode(...BYTES)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  try { sessionStorage.setItem("prismal_signin_browser", value); } catch {}
  return value;
}
*/

// Is this browser signed in right now? A sign-in left idle longer than IDLE_SIGN_OUT_MS signs out as soon as a
// signed-in page opens, so it doesn't count, and neither does one past the end its token gives (like Boot.js's
// signInOver).
function signedInNow() {
  const TOKEN = readStored("prismal_jwt");
  const LAST = Number(readStored("prismal_last_activity") || 0);
  if (!TOKEN || (LAST && Date.now() - LAST >= IDLE_SIGN_OUT_MS)) return false;
  try {
    const CLAIMS = JSON.parse(atob(TOKEN.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof CLAIMS.exp !== "number" || CLAIMS.exp * 1000 > Date.now();
  } catch {
    return true;
  }
}

// Save a value (null removes it)
function writeStored(KEY, VALUE) {
  try {
    if (VALUE === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, VALUE);
  } catch {}
}

/* #endregion 1) GLOBAL STATE + HELPERS */



/*======================================================================
 * #region 2) SCROLL OWNERSHIP (DOCUMENT IS SCROLLER)
 *====================================================================*/

/* GROUP: Lock scroll during transitions */
// We lock both html and body for maximum cross-browser reliability.
function disableDocumentScroll() {
  const CONTAINER = getTransitionContainer();

  document.documentElement.classList.remove("canScroll");
  document.documentElement.style.overflowY = "hidden";
  document.body.style.overflowY = "hidden";

  if (CONTAINER) CONTAINER.style.overflowY = "visible";
}

/* GROUP: Restore scroll after transitions/load */
// Put scroll back on the document. (html.canScroll: How It Works' wide tables scroll sideways again too, budgetStyle.css)
function enableDocumentScroll() {
  const CONTAINER = getTransitionContainer();

  document.documentElement.classList.add("canScroll");
  document.documentElement.style.overflowY = "auto";
  document.body.style.overflowY = "visible";
  if (CONTAINER) CONTAINER.style.overflowY = "hidden";
  settlePage();
}

/* GROUP: The page stays at its top while it slides in */
// While a page is still sliding in, it's below the screen, so anything that brings a spot into view (a box taking the
// focus, the browser filling in a password, a #spot in the address) would scroll the page down by that much, and it
// would land scrolled to the bottom. So until it's in place it stays at its top (unless the browser is putting it back
// where it was: Back, Forward, or a reload), and then a #spot in the address is scrolled to.
let PAGE_SETTLED = false;
// Where the page is held while it slides in: its top, or the #spot in the address, scrolled to before the slide starts so
// the page slides in right to it (holdSpot) instead of sliding in at its top and then jumping there
let HELD_SCROLL = 0;
let SLID_TO_SPOT = false;

// Is the browser putting this page back where it was? (Back, Forward, or a reload)
function isReturningPage() {
  if (isBackForwardNavigation()) return true;
  try { return performance.getEntriesByType("navigation")[0]?.type === "reload"; } catch { return false; }
}

window.addEventListener("scroll", () => {
  if (PAGE_SETTLED || isReturningPage()) return;
  const Y = window.scrollY || document.documentElement.scrollTop || 0;
  if (Math.abs(Y - HELD_SCROLL) > 1) window.scrollTo(0, HELD_SCROLL);
}, { passive: true });

// The page has slid in: it scrolls normally from here, and a #spot in the address that wasn't drawn in time to slide in
// to (holdSpot) comes into view now
function settlePage() {
  if (PAGE_SETTLED) return;
  PAGE_SETTLED = true;
  // (The cards under the top one may still be catching up: their slide ends a moment after the page's, and they stop
  // following once it has)
  document.documentElement.classList.remove(...SLIDE_IN_CLASSES);
  if (document.documentElement.classList.contains("cardsFollow")) {
    whenAnimationsDone(getTransitionContainer(), { subtree: true }).then(() => document.documentElement.classList.remove("cardsFollow"));
  }
  if (!location.hash || isReturningPage() || SLID_TO_SPOT) return;
  showSpotWhenDrawn(location.hash.slice(1));
}

/* GROUP: Sliding in to a #spot */
// A page opened at a #spot (a link to a card, like the Kitchen tab's to Settings' Kitchen Settings card) is scrolled there before it
// slides in, so it slides in right to it. It waits a moment for the spot to be drawn and showing (a budget page's cards
// come after its budget: at most SPOT_WAIT_MS; a card drawn later still comes into view once the page settles), opens
// the folds around it, and measures its place without the slide's offset (offsetTop doesn't count transforms), less its
// scroll margin, the way scrolling it into view would put it. A page's own script that brings a card into view uses
// showSpot, so it never scrolls against the slide.
const SPOT_WAIT_MS = 1200;
let HELD_SPOT = null; // The spot the page is held at, once one is

// The #spot the address names, or null (none, a hash that carries a value like #signin=, or a page being put back)
function addressSpotId() {
  const ID = location.hash.slice(1);
  return ID && !ID.includes("=") && !isReturningPage() ? ID : null;
}

// The element a #spot names, once it's drawn and showing
function findSpot(ID) {
  let SPOT = null;
  try { SPOT = document.getElementById(decodeURIComponent(ID)); } catch {}
  return SPOT && SPOT.getClientRects().length > 0 ? SPOT : null;
}

// Resolves once the address's #spot is drawn and showing, or after SPOT_WAIT_MS at the most (at once with no spot)
function whenSpotDrawn() {
  const ID = addressSpotId();
  if (!ID) return Promise.resolve();
  // (A budget page's cards are drawn once its budget is in)
  const READY = window.workspaceReady ? Promise.resolve(window.workspaceReady).catch(() => {}).then(() => new Promise(DONE => requestAnimationFrame(DONE))) : Promise.resolve();
  const DRAWN = READY.then(() => (findSpot(ID) ? null : new Promise((DONE) => {
    const WATCH = new MutationObserver(() => {
      if (!findSpot(ID)) return;
      WATCH.disconnect();
      DONE();
    });
    WATCH.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class"] });
    setTimeout(() => { WATCH.disconnect(); DONE(); }, SPOT_WAIT_MS);
  })));
  return Promise.race([DRAWN, new Promise(DONE => setTimeout(DONE, SPOT_WAIT_MS))]);
}

// Hold the page at a spot (the address's, or one a page's script asked for): its folds open, scrolled there at once
function holdSpot(SPOT = HELD_SPOT || (addressSpotId() ? findSpot(addressSpotId()) : null)) {
  if (!SPOT) return;
  for (let FOLD = SPOT.closest("[data-fold]"); FOLD; FOLD = FOLD.parentElement?.closest("[data-fold]")) {
    wireFold(FOLD);
    if (FOLD.classList.contains("isFolded")) showFold(FOLD, true);
  }
  let TOP = 0;
  for (let NODE = SPOT; NODE; NODE = NODE.offsetParent) TOP += NODE.offsetTop;
  TOP -= parseFloat(getComputedStyle(SPOT).scrollMarginTop) || 0;
  const MOST = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  HELD_SPOT = SPOT;
  HELD_SCROLL = Math.round(Math.min(MOST, Math.max(0, TOP)));
  SLID_TO_SPOT = true;
  window.scrollTo(0, HELD_SCROLL);
}

// A page's own script bringing a card into view (one drawn once its data came, or opened first): while the page is
// still to slide in or sliding, it's held there (it slides in to it); once it's in place, it scrolls there.
function showSpot(SPOT) {
  if (!SPOT) return;
  if (PAGE_SETTLED || isReturningPage()) return SPOT.scrollIntoView({ block: "start" });
  holdSpot(SPOT);
}
window.showSpot = showSpot;

/* #endregion 2) SCROLL OWNERSHIP (DOCUMENT IS SCROLLER) */



/*======================================================================
 * #region 3) PAGE LOAD (SLIDE-IN + BACK BUTTON)
 *====================================================================*/

/* GROUP: Slide in */
// The page slides in once everything has loaded, so images and fonts are settled first. A page still
// waiting on something slow (a big image on a weak connection) slides in anyway after a moment.
const SLIDE_IN_AT_THE_LATEST_MS = 1500;
let HAS_SLID_IN = false;

// The page slides in (once)
function slideIn() {
  if (HAS_SLID_IN) return;
  HAS_SLID_IN = true;
  const CONTAINER = getTransitionContainer();
  if (!CONTAINER) return;
  // (Opened at a #spot: it's scrolled there first, so the page slides in right to it)
  whenSpotDrawn().then(() => requestAnimationFrame(() => {
    holdSpot();
    CONTAINER.classList.add("ready");
    // Scrolling comes back when the slide says it's done: finished, cut short, or none at all (reduced motion). By a
    // tab, only the page under the header and the tabs slides, so that's what's waited for.
    const MOVING = document.documentElement.classList.contains("tabSlide") ? firstSlidingPart() || CONTAINER : CONTAINER;
    whenAnimationsDone(MOVING).then(() => { if (!IS_TRANSITION_ACTIVE) enableDocumentScroll(); });
  }));
}

window.addEventListener("load", () => {
  slideIn();
  setUpBackButton();
});
setTimeout(slideIn, SLIDE_IN_AT_THE_LATEST_MS);

/* GROUP: Back button logic (supports multiple pages) */
function setUpBackButton() {
  const { REFERRER, IS_INTERNAL_REFERRER, CAME_FROM_MENU_PAGE, CAME_FROM_HOME_PAGE, CAME_FROM_LOGIN_PAGE } = getReferrerInfo();

  // The Menu's pages: Back goes to the page that opened this one (the Menu, unless another of the site's pages did)
  const MENU_BACK = document.getElementById("menuBack");
  if (MENU_BACK && IS_INTERNAL_REFERRER && !CAME_FROM_LOGIN_PAGE) MENU_BACK.href = REFERRER;

  // Some pages may have different back buttons; use whichever exists.
  const HOME_BACK = document.getElementById("homeBack");
  const NORMAL_BACK = document.getElementById("normalBack");
  const BACK_LINK = HOME_BACK || NORMAL_BACK;

  if (!BACK_LINK) return;

  // If we came from Menu or directly from Homepage, hide "back" (avoid weird loops).
  if (CAME_FROM_MENU_PAGE && HOME_BACK || CAME_FROM_HOME_PAGE && NORMAL_BACK || CAME_FROM_LOGIN_PAGE && BACK_LINK) {
    BACK_LINK.hidden = true;
    return;
  }

  // One of the site's pages opened this one: Back goes to it (the "back" keyword, transitionTo). Otherwise it hides.
  BACK_LINK.hidden = !IS_INTERNAL_REFERRER;
}

/* #endregion 3) PAGE LOAD (SLIDE-IN + BACK BUTTON) */



/*======================================================================
 * #region 4) BACK/FORWARD CACHE (PAGESHOW)
 *====================================================================*/

/* GROUP: Repair state after bfcache restore */
// pageshow fires when a page is shown, including bfcache restores.
// We repair timers, transition flags, and CSS classes so the UI is stable.
window.addEventListener("pageshow", (EVENT) => {
  const CONTAINER = getTransitionContainer();
  if (!CONTAINER) return;

  // Back to a signed-in page after signing out (it came back from the back/forward cache): go where Boot.js sends a
  // page opened signed out (the login page, or an icon's app's own page, signedOutPlace), which slides in like any
  // sign-out, and nothing slides this page out on the way. Back to the front page after signing in: the budget.
  if (!readStored("prismal_jwt") && !window.PUBLIC_PAGE) {
    const PLACE = typeof window.signedOutPlace === "function" ? window.signedOutPlace() : "/login.html";
    const HERE = location.pathname + location.search + location.hash;
    IS_TRANSITION_ACTIVE = true;
    writeSession("prismal_return_to", HERE);
    if (PLACE !== "/login.html") {
      writeSession(QUICK_APP_KEY, PLACE);
      writeSession(QUICK_RETURN_KEY, HERE);
      writeSession(APP_LEFT_KEY, null);
    }
    leaveNote(pageOf(PLACE) || "login", "right");
    window.location.replace(PLACE);
    return;
  }
  if (window.FRONT_PAGE && readStored("prismal_jwt")) {
    window.location.reload();
    return;
  }

  clearPendingTransitionTimers();

  S = window.STARFIELD;
  if (S && typeof S.setFrozen === "function") S.setFrozen(false);

  if (!isBackForwardNavigation(EVENT)) return;
  bringPageBack();
  CONTAINER.scrollTop = 0;
});

// A page that slid out shows again: Back or Forward brought it back, or it was still here after it was left (section 5).
// It slides back in the way it left. Its slide out was still easing to a stop when it was left, so that's stopped where
// it was headed first, or the page would jump back instead. One that slid up or down stays clipped to the screen until
// it's back (section 6 takes the clip off), so what's above or below doesn't run past.
function bringPageBack() {
  const CONTAINER = getTransitionContainer();
  if (!CONTAINER) return;
  stopWaitingToBeGone();
  if (CONTAINER.getAnimations) CONTAINER.getAnimations().forEach(ANIMATION => ANIMATION.cancel());
  void getComputedStyle(CONTAINER).transform; // (where it went is where its slide back starts)
  CONTAINER.classList.remove("slide-out", "tab-slide-out", ...Object.values(SLIDE_OUT_CLASSES));
  CONTAINER.classList.add("ready");
  document.documentElement.classList.remove(...SLIDE_IN_CLASSES);
  whenAnimationsDone(CONTAINER).then(() => { if (!IS_TRANSITION_ACTIVE) CONTAINER.style.clipPath = ""; });
  // A tab's glow that was sliding over when the page was left goes back where it belongs
  document.querySelectorAll(".tabGlow").forEach(GLOW => GLOW.remove());
  document.querySelectorAll(".pageTabs.isGliding").forEach(TABS => TABS.classList.remove("isGliding"));
  document.querySelectorAll(".isGlideTarget").forEach(TAB => TAB.classList.remove("isGlideTarget"));
  try { sessionStorage.removeItem("prismal_testing_slide"); } catch {} // (The note for the page it was going to)
  IS_TRANSITION_ACTIVE = false;
  enableDocumentScroll();
  S = window.STARFIELD;
  if (S && typeof S.setFrozen === "function") S.setFrozen(false);
}

/* #endregion 4) BACK/FORWARD CACHE (PAGESHOW) */



/*======================================================================
 * #region 5) TRANSITION NAVIGATION (SLIDE-OUT THEN LEAVE)
 *====================================================================*/

/* GROUP: Transition navigation entry point */
// Animate slide-out, then navigate once the page is out of sight.
// ADDRESS may be a real href, the special keyword "back", or HISTORY_BACK (the browser's own back, to the page before
// this one in the tab: BACK). WAY: which way the page slides (slideWay works it out when it's left out). Between the budget's four pages ("tab"), only the page under the header and the tabs slides out,
// while the glow on the tab that's showing slides over to the next page's tab. The next page slides in the same way:
// this tab's session storage keeps a note for it (Boot.js).
function transitionTo(ADDRESS, useReplace = false, WAY) {
  if (IS_TRANSITION_ACTIVE) return;
  if (!ADDRESS) return;

  /* GROUP: "back" keyword support */
  if (ADDRESS === "back") ADDRESS = getReferrerInfo().IS_INTERNAL_REFERRER ? CAME_FROM : "/testing/";
  // (The browser's own back: the page it goes to is the one that opened this one, as far as the page can tell)
  const IN_HISTORY = ADDRESS === HISTORY_BACK;
  const REFERRED = IN_HISTORY && getReferrerInfo().IS_INTERNAL_REFERRER ? CAME_FROM : "";

  /* GROUP: Which way, and the note for the next page */
  const TO = IN_HISTORY ? (REFERRED ? pageOf(REFERRED) : null) : pageOf(ADDRESS);
  if (WAY === undefined) WAY = slideWay(window.PAGE, TO);
  const CONTAINER = getTransitionContainer();
  const TAB = WAY === "tab" ? tabFor(TO) : null;
  if (WAY === "tab" && !(TAB && firstSlidingPart())) WAY = null;
  const MOVING = WAY === "tab" ? firstSlidingPart() : CONTAINER;
  // Leaving another way while this page is still sliding in by its tab: the whole page slides out after all
  if (WAY !== "tab") document.documentElement.classList.remove("tabSlide");
  document.documentElement.classList.remove("cardsFollow");
  const DURATION_MS = getSlideDurationSeconds(WAY === "tab") * 1000;
  if (TO) leaveNote(TO, WAY);

  /* GROUP: Floating windows close before the page slides out */
  // (Their entries in the tab's history aren't taken off as they close: the next page takes the top one's place, BACK)
  if (window.BackLayers?.leaving() && !IN_HISTORY) useReplace = true;
  closeFloatingWindows();

  // (A page that slid out stays marked as leaving until it's gone: it opens the next page before its slide has quite
  // ended, and that end mustn't give it back its scrolling. Brought back by Back or Forward, section 4 unmarks it.)
  const LEAVE = () => {
    if (IN_HISTORY) history.back();
    else if (useReplace) window.location.replace(ADDRESS);
    else window.location.href = ADDRESS;
  };

  /* GROUP: Leaving without a slide */
  // Nothing to animate (no container, or reduced motion), a page that hasn't slid in yet (it's still out of sight),
  // changes that couldn't be saved (the browser asks before the page is left, and staying keeps the page as it is), or
  // Quick Budget in its icon's app: there the link is followed during the tap itself, since a phone can open a page of the
  // site outside the app, or hold back a link followed a moment after the tap, and the page would be left slid out. A
  // change still saving goes first here too (afterSaves), except in Quick Budget's app.
  if (!CONTAINER || DURATION_MS === 0 || !CONTAINER.classList.contains("ready") || (hasChangesToSave() && !savesInFlight()) || (RUNNING_AS_APP && window.PAGE === "quick")) {
    // (Taps wait while a save goes first; once it's done, a page that stays after all, when the browser asks before
    // it's left, takes taps again)
    const GO = () => {
      IS_TRANSITION_ACTIVE = false;
      freezeAndSaveStarfield();
      LEAVE();
    };
    if (RUNNING_AS_APP && window.PAGE === "quick") return GO();
    IS_TRANSITION_ACTIVE = savesInFlight();
    afterSaves(SLIDE_OUT_RUN, GO);
    return;
  }

  clearPendingTransitionTimers();
  IS_TRANSITION_ACTIVE = true;
  if (TO && !IN_HISTORY) prefetchPage(ADDRESS, TO);

  /* GROUP: Slide distance computation (supports different scroll owners) */
  const CONTAINER_SCROLL = CONTAINER.scrollTop || 0;
  const DOC_SCROLL = document.documentElement.scrollTop || document.body.scrollTop || 0;
  const ACTIVE_SCROLL = Math.max(DOC_SCROLL, CONTAINER_SCROLL);
  const SIDEWAYS = WAY === "left" || WAY === "right";

  if (WAY === "tab") {
    // The page under the tabs, from where it's scrolled to below the screen. The header and the tabs stay: scrolled
    // down, they glide back to the top while the page slides out, so they're right where the next page's are.
    document.documentElement.style.setProperty("--SLIDE_DISTANCE", `${(window.innerHeight * 1.1) + ACTIVE_SCROLL}px`);
    if (DOC_SCROLL > 0) window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  } else {
    // The whole page, just past the screen's edge. Sliding up or down, only the part on the screen slides (what's
    // above or below it would otherwise run past on its way out).
    document.documentElement.style.setProperty("--SLIDE_DISTANCE", `${(SIDEWAYS ? window.innerWidth : window.innerHeight) * 1.1}px`);
    if (!SIDEWAYS) clipToScreen(CONTAINER, ACTIVE_SCROLL);
  }
  disableDocumentScroll();

  /* GROUP: Start slide-out */
  window.Sounds?.playTransition(); // (A crystal rolling across crystals, over before the next page opens)
  if (WAY === "tab") {
    CONTAINER.classList.add("tab-slide-out");
    glideTabGlow(TAB, DURATION_MS);
  } else {
    CONTAINER.classList.add("slide-out");
    if (SLIDE_OUT_CLASSES[WAY]) CONTAINER.classList.add(SLIDE_OUT_CLASSES[WAY]);
  }

  /* GROUP: Navigate once the sliding part is out of sight */
  // The slide eases into its end, and by OUT_OF_SIGHT of its time the page is already past the screen's edge, so the
  // next page opens then instead of after that last unseen stretch (a shorter pause between the two slides). Where the
  // slide's progress can't be read, its end does it: its transitionend, or its own finished message (which also comes
  // when it's cut short). Whichever comes first navigates, once.
  // Once it's out of sight, a change still being saved goes first (afterSaves), then the page leaves. The stars keep
  // moving until the page is gone: the latest of them is kept for the next page, which moves them on by the time that
  // passed (Starfield Setup.js keepForNextPage, and the engine's catch-up), so they never stop between the two.
  const RUN = SLIDE_OUT_RUN;
  let OUT = false;
  const onDone = (EVENT) => {
    // Only accept that part's transform finishing,
    // not random child transitions bubbling up.
    if (EVENT && (EVENT.target !== MOVING || EVENT.propertyName !== "transform")) return;
    if (RUN !== SLIDE_OUT_RUN || OUT) return;
    OUT = true;

    CONTAINER.removeEventListener("transitionend", onDone);
    afterSaves(RUN, () => {
      clearPendingTransitionTimers();
      // (A change that couldn't be saved: the browser asks before the page is left, so it's brought back first, and
      // staying keeps it on the screen as it was)
      if (hasChangesToSave()) {
        bringPageBack();
        LEAVE();
        return;
      }
      window.STARFIELD?.keepForNextPage?.();
      LEAVE();
      waitToBeGone();
    });
  };

  CONTAINER.addEventListener("transitionend", onDone);
  const SLIDE = MOVING.getAnimations ? MOVING.getAnimations().find(ANIMATION => ANIMATION.transitionProperty === "transform") : null;
  const watchSlide = () => {
    if (!IS_TRANSITION_ACTIVE) return;
    if (SLIDE.currentTime >= DURATION_MS * OUT_OF_SIGHT) onDone();
    else requestAnimationFrame(watchSlide);
  };
  // (Its end, or none to wait for: reduced motion, or a browser that can't say; and caught should its end never come)
  if (SLIDE) requestAnimationFrame(watchSlide);
  whenAnimationsDone(MOVING).then(() => onDone());
}

// How long a page that was left can stay on the screen before it shows again: STILL_HERE_MS once the next page has come
// (its prefetch, below, loaded), since it opens right after that, and STILL_HERE_MOST_MS while it's still coming (a slow
// connection) or where the browser can't say (one that doesn't prefetch)
const STILL_HERE_MS = 5000;
const STILL_HERE_MOST_MS = 45000;
const STILL_HERE_LOOK_MS = 1000;
let NEXT_PAGE_CAME = null; // The next page's prefetch: false while it's coming, true once it came (or failed), null unknown

// A page that slid out and was left, but is still here: the link opened outside this page (a phone's app can open the
// site's other pages in a window of their own, which comes back here once it's closed) or was held back. It comes back
// into view instead of leaving just the starfield: when it's back on the screen after being hidden, or if it's still on
// the screen that long after it was left (see STILL_HERE_MS). A next page that's only slow to come leaves it out of sight.
function waitToBeGone() {
  stopWaitingToBeGone();
  let WAS_HIDDEN = document.visibilityState === "hidden";
  const LEFT_AT = Date.now();
  const onVisibility = () => {
    if (document.visibilityState === "hidden") WAS_HIDDEN = true;
    else if (WAS_HIDDEN) bringPageBack();
  };
  document.addEventListener("visibilitychange", onVisibility);
  const look = () => {
    if (!STILL_HERE) return;
    if (document.visibilityState !== "visible") {
      WAS_HIDDEN = true;
      return;
    }
    const WAITED = Date.now() - LEFT_AT;
    if ((NEXT_PAGE_CAME === true && WAITED >= STILL_HERE_MS) || WAITED >= STILL_HERE_MOST_MS) bringPageBack();
    else STILL_HERE.timer = setTimeout(look, STILL_HERE_LOOK_MS);
  };
  STILL_HERE = { onVisibility, timer: setTimeout(look, STILL_HERE_MS) };
}

// The page is gone (or back): nothing more to wait for
function stopWaitingToBeGone() {
  if (!STILL_HERE) return;
  clearTimeout(STILL_HERE.timer);
  document.removeEventListener("visibilitychange", STILL_HERE.onVisibility);
  STILL_HERE = null;
}

// The note for the next page (page TO), so it slides in the way this one slides out (Boot.js reads it)
function leaveNote(TO, WAY) {
  try { sessionStorage.setItem("prismal_testing_slide", JSON.stringify({ page: TO, way: WAY, at: Date.now() })); } catch {}
}

// This page's tab for page TO (one of the budget's four pages), or null
function tabFor(TO) {
  return [...document.querySelectorAll(".pageTabs a.pageTab")].find(TAB => pageOf(TAB.getAttribute("href")) === TO) || null;
}

// The page is clipped to the part of it on the screen (in its own pixels, so the clip moves with it)
function clipToScreen(CONTAINER, SCROLL) {
  const TOP = Math.max(0, SCROLL - CONTAINER.offsetTop);
  const BOTTOM = Math.max(0, CONTAINER.offsetTop + CONTAINER.offsetHeight - SCROLL - window.innerHeight);
  CONTAINER.style.clipPath = `inset(${TOP}px 0 ${BOTTOM}px 0)`;
}

// Changes the server doesn't have yet (Process Budget.js): the browser asks about them before the page is left
function hasChangesToSave() {
  return typeof hasUnsavedChanges === "function" && typeof workspaceLoaded !== "undefined" && workspaceLoaded && hasUnsavedChanges();
}

/* GROUP: Saving before leaving */
// A change still being made or saved (Process Budget.js changesInFlight: like a switch turned off a moment before a link
// is tapped) goes first: left then, it could be left half done. The page waits for it, up to LEAVE_SAVE_WAIT_MS, with
// "Saving..." over the stars (no animation, so it's there and gone at once), then THEN runs whether or not the save is
// done (a save still on its way then has the browser ask before the page is left, as always). Nothing saving: THEN runs
// right away. RUN: the slide out's number, so a page brought back meanwhile (Back, section 4) doesn't leave after all.
function savesInFlight() {
  return typeof window.whenChangesSaved === "function" && typeof window.changesInFlight === "function" && window.changesInFlight();
}

// THEN, once nothing is saving (with the note up meanwhile), unless the page came back since slide out RUN
function afterSaves(RUN, THEN) {
  if (!savesInFlight()) return THEN();
  showSavingNote(true);
  window.whenChangesSaved(LEAVE_SAVE_WAIT_MS).then(() => {
    showSavingNote(false);
    if (RUN === SLIDE_OUT_RUN) THEN();
  });
}

// The note itself, in the layer that always follows the screen
function showSavingNote(SHOW) {
  let NOTE = document.getElementById("savingNote");
  if (!NOTE && !SHOW) return;
  if (!NOTE) {
    NOTE = document.createElement("div");
    NOTE.id = "savingNote";
    NOTE.className = "savingNote";
    NOTE.setAttribute("role", "status");
    NOTE.textContent = "Saving...";
    NOTE_LIST.appendChild(NOTE);
  }
  NOTE.hidden = !SHOW;
}

/* GROUP: The next page loads while this one slides out */
// The next page, Boot.js (every page's first script, which browsers check for a newer copy each time), and the page's
// other scripts are fetched as soon as the slide starts, so they're here by the time it ends and the next page slides
// in sooner. (A browser that doesn't prefetch loads them when the page opens, as always.)
function prefetchPage(ADDRESS, TO, TRACK = true) {
  const ADDRESSES = [ADDRESS, "/testing/Javascript/Boot.js", ...(typeof window.pageScripts === "function" ? window.pageScripts(TO) : [])];
  ADDRESSES.forEach((HREF, AT) => {
    const LINK = document.createElement("link");
    LINK.rel = "prefetch";
    LINK.href = HREF;
    // (Whether the next page itself has come: see waitToBeGone)
    if (AT === 0 && TRACK) {
      NEXT_PAGE_CAME = LINK.relList && LINK.relList.supports && LINK.relList.supports("prefetch") ? false : null;
      const CAME = () => { if (NEXT_PAGE_CAME === false) NEXT_PAGE_CAME = true; };
      LINK.addEventListener("load", CAME);
      LINK.addEventListener("error", CAME);
    }
    document.head.appendChild(LINK);
  });
}

/* GROUP: The tab's glow slides to the tab that was tapped */
// While the page under the tabs slides out, the glow on the tab that's showing slides up or down to the tab that was
// tapped, where the next page has it already: a copy of its bright edge, glow, and dot does the moving (the tabs keep
// their places), and the light inside fades from the tab it left into the tapped one in the same time (budgetStyle.css
// .isGliding), so the tapped one looks just like the next page's when it comes.
function glideTabGlow(TAB, DURATION_MS) {
  const TABS = TAB.closest(".pageTabs");
  const CURRENT = TABS && TABS.querySelector('.pageTab[aria-current="page"]');
  if (!CURRENT || CURRENT === TAB || !TABS.animate) return;
  const BOX = (EL) => ({ left: EL.offsetLeft, top: EL.offsetTop, width: EL.offsetWidth, height: EL.offsetHeight });
  const FROM = BOX(CURRENT);
  const TO = BOX(TAB);
  // It gets there a little before the page leaves, so it rests on its tab for a moment
  const GLIDE_MS = Math.max(200, DURATION_MS * 0.75);
  const GLOW = document.createElement("span");
  GLOW.className = "tabGlow";
  GLOW.setAttribute("aria-hidden", "true");
  Object.assign(GLOW.style, { left: `${FROM.left}px`, top: `${FROM.top}px`, width: `${FROM.width}px`, height: `${FROM.height}px` });
  TABS.style.setProperty("--GLIDE_TIME", `${GLIDE_MS}ms`);
  TABS.appendChild(GLOW);
  TABS.classList.add("isGliding");
  TAB.classList.add("isGlideTarget");
  GLOW.animate([
    { transform: "translate(0, 0)", width: `${FROM.width}px`, height: `${FROM.height}px` },
    { transform: `translate(${TO.left - FROM.left}px, ${TO.top - FROM.top}px)`, width: `${TO.width}px`, height: `${TO.height}px` }
  ], { duration: GLIDE_MS, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" });
}

/* #endregion 5) TRANSITION NAVIGATION (SLIDE-OUT THEN LEAVE) */



/*======================================================================
 * #region 6) LINKS, SIGNING OUT, HELP, MISSING IMAGES
 *====================================================================*/

/* GROUP: Small DOM utility */
// Toggle an element's hidden state by id. Returns the element (null if there isn't one).
function toggleElement(ELEMENT_ID) {
  if (!ELEMENT_ID) return null;
  const ELEMENT = document.getElementById(ELEMENT_ID);
  if (ELEMENT) ELEMENT.hidden = !ELEMENT.hidden;
  return ELEMENT;
}

/* GROUP: Touch tap vs swipe */
// A touch that moved more than a tap (a scroll that happened to end on a link) doesn't follow the link.
// Listening on the document covers every link, including ones added later.
let TOUCH = null; // { id, x, y, moved } for the touch in progress

document.addEventListener("pointerdown", (EVENT) => {
  TOUCH = EVENT.pointerType === "touch" ? { id: EVENT.pointerId, x: EVENT.clientX, y: EVENT.clientY, moved: false } : null;
}, { capture: true, passive: true });

document.addEventListener("pointermove", (EVENT) => {
  if (!TOUCH || EVENT.pointerId !== TOUCH.id || TOUCH.moved) return;
  if (Math.hypot(EVENT.clientX - TOUCH.x, EVENT.clientY - TOUCH.y) > 10) TOUCH.moved = true;
}, { capture: true, passive: true });

/* GROUP: Click (all inputs) */
// Links within the site slide the page out first. Everything else behaves like any link: other sites,
// other apps (mail, phone, calendars), new tabs and downloads, links opened with a modifier key or the
// middle button, and a spot on this same page (like How It Works' contents, which just scrolls there).
document.addEventListener("click", (EVENT) => {
  const LINK = EVENT.target.closest?.("a[href]");
  if (!LINK || EVENT.defaultPrevented) return;
  const HREF = LINK.getAttribute("href");

  // Touch swipe that ended on the link: don't navigate
  if (TOUCH && TOUCH.moved) {
    EVENT.preventDefault();
    return;
  }

  // The tab for the page that's already showing (aria-current="page"): nothing to go to
  if (LINK.getAttribute("aria-current") === "page") {
    EVENT.preventDefault();
    return;
  }

  // Special keywords
  if (HREF === "back") {
    EVENT.preventDefault();
    transitionTo("back");
    return;
  }
  if (HREF === "logout") {
    EVENT.preventDefault();
    // (Not while the page is already leaving for another: it would sign out, and the next page open signed out)
    if (!IS_TRANSITION_ACTIVE) signOut();
    return;
  }

  if (EVENT.button !== 0 || EVENT.metaKey || EVENT.ctrlKey || EVENT.shiftKey || EVENT.altKey) return;
  if (LINK.target === "_blank" || LINK.hasAttribute("download")) return;

  let TARGET;
  try { TARGET = new URL(HREF, location.href); } catch { return; }
  if (TARGET.origin !== location.origin || !/^https?:$/.test(TARGET.protocol)) return;
  if (TARGET.pathname === location.pathname && TARGET.search === location.search && TARGET.hash) return;

  // Everything else: we own navigation timing (and which way the page slides, see slideWay)
  EVENT.preventDefault();
  transitionTo(TARGET.href);
});

/* GROUP: The next page starts loading at the first touch */
// A link to another of the site's pages starts loading that page and its scripts (prefetchPage) as soon as a finger
// touches it, a mouse rests on it, or it takes the focus, before it's even tapped, so the next page is here by the time
// this one has slid out. Once for each page, and not where the device asks to save data.
const WARMED_PAGES = new Set();

// A link touched, hovered, or focused: its page (one of the site's others) starts loading, once
function warmLink(EVENT) {
  const LINK = EVENT.target.closest?.("a[href]");
  if (!LINK || IS_TRANSITION_ACTIVE || LINK.target === "_blank" || LINK.hasAttribute("download")) return;
  if (navigator.connection && navigator.connection.saveData) return;
  let TARGET;
  try { TARGET = new URL(LINK.getAttribute("href"), location.href); } catch { return; }
  if (TARGET.origin !== location.origin || TARGET.pathname === location.pathname) return;
  const TO = pageOf(TARGET.href);
  if (!TO || WARMED_PAGES.has(TARGET.pathname)) return;
  WARMED_PAGES.add(TARGET.pathname);
  prefetchPage(TARGET.origin + TARGET.pathname, TO, false);
}
document.addEventListener("pointerover", warmLink, { passive: true });
document.addEventListener("touchstart", warmLink, { passive: true });
document.addEventListener("focusin", warmLink);

/* GROUP: Signing out */
// Signing out (or deleting the account) forgets everything this browser kept for the account, including
// this tab's Undo history and the budget it had open, but keeps the device's own choices: whether analytics is off here, its date format,
// whether music and sound effects are off (Sounds.js), the kind of phone picked for the Steps for lists, the passkey
// it last signed in with (Passkeys.js; the login page tries it by itself), the Quick Budget icons it made or used
// (their entries are added when the budget opens here, see holdQuickEntries), the day picked for Bob's Accounts
// card, the days each Wavelength Planning card adds up, and the tracker's From and To for Bob and each Snapshot card
// (Bob Page.js), its theme and Custom theme and its Reduced Motion
// switches (Boot.js), so the next sign-in here
// looks the same, whether push notifications were turned off here on purpose (Notifications.js), and what Home's
// calendar shows here: the budget, the calendar, or both, which Calendar Fractals are checked, whether a zoomed day
// lists its calendar entries, and the Quick Calendar icons this device made or used (Fractals.js), whether Home's
// calendar is in List Mode, each account's Taxes page answers (Taxes.js: they're kept only here), which Change Logs
// rows it has seen (Home's count of other devices' edits, see markLogsSeen in Process Budget.js), and the Snapshot and
// Quick Lists icons it made or used (rememberSnapshotIcon and rememberListsIcon there).
const DEVICE_SETTINGS = ["prismal_analytics", "prismal_testing_date_format", "prismal_testing_time_format", "prismal_testing_look_ahead", "prismal_testing_music", "prismal_testing_sound_effects", "prismal_device", "prismal_last_passkey", "prismal_testing_quick_icons", "prismal_testing_bob_accounts_day", "prismal_testing_wave_days", "prismal_testing_tracker_days",
  "prismal_testing_theme", "prismal_testing_custom_theme", "prismal_testing_still_stars", "prismal_testing_less_motion", "prismal_push_off", "prismal_push_asked",
  "prismal_testing_calendar_view", "prismal_testing_fractals_off", "prismal_testing_folded_sections", "prismal_testing_calendar_list", "prismal_testing_quickcal_icons", "prismal_testing_list_mode", "prismal_testing_logs_seen", "prismal_testing_bob_okayed",
  "prismal_testing_kitchen", "prismal_testing_reminders_ok", "prismal_testing_quickcal_list", "prismal_device_name", "prismal_testing_taxes", "prismal_testing_snapshot_icons",
  "prismal_testing_browser", "prismal_testing_icon_theme", "prismal_testing_icon_own_themes", "prismal_testing_quicklists_icons"];
function clearSignedInData() {
  try {
    // (Signing out here signs the site out too, and never touches the settings it keeps for this device)
    const KEPT = [...DEVICE_SETTINGS, ...(window.TESTING_SIDE ? DEVICE_SETTINGS.map(KEY => KEY.replace("prismal_testing_", "prismal_")) : [])];
    Object.keys(localStorage).filter(KEY => !KEPT.includes(KEY)).forEach(KEY => localStorage.removeItem(KEY));
  } catch {}
  clearTabData();
}

// What this tab alone keeps for the account: its Undo lists, its open budget, the sections opened, and where Back goes
function clearTabData() {
  try {
    Object.keys(sessionStorage).filter(KEY => KEY.startsWith("prismal_testing_undo_") || ["prismal_testing_budget", "prismal_testing_folds_open", CAME_FROM_KEY].includes(KEY)).forEach(KEY => sessionStorage.removeItem(KEY));
  } catch {}
}

// Signing out ends the session on the server too, so its token stops working everywhere, even a copy.
// keepalive lets the request finish while the page moves on.
function endServerSession() {
  const TOKEN = readStored("prismal_jwt");
  if (!TOKEN || !window.API_BASE_URL) return;
  try {
    fetch(`${window.API_BASE_URL}/api/logout`, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}` }, keepalive: true }).catch(() => {});
  } catch {}
}

// Logout. A change that hasn't reached the server yet (offline) would be lost, so that asks first. Once
// it's decided, nothing more is saved and leaving doesn't ask again. The login page then waits for a sign-in
// instead of trying this device's passkey by itself, so another account can sign in. Signing out, of any kind,
// slides right.
function signOut() {
  if (hasChangesToSave() && !window.confirm("Some of your changes haven't been saved yet (they'll save once you're back online). Sign out anyway and lose them?")) return;
  if (typeof workspaceLoaded !== "undefined") workspaceLoaded = false;
  endServerSession();
  clearSignedInData();
  try { sessionStorage.setItem("prismal_signed_out", "logout"); } catch {}
  transitionTo("/login.html", true, "right");
}

// A sign-in that's over but not signed out yet is signed out as a page that works without it opens, the server's session
// too: one left 15 minutes idle on every such page (the login page, an icon's page, where Boot.js sends a page opened
// with it, and the rest), and one past the end its token gives on the login page only. (That end is read by this device's
// clock, which can be off by a day, so opening How It Works never signs out over it: the next signed-in page asks the
// server.) The login page then says why (Login.js SIGNED_OUT_REASONS). A signed-in page signs it out itself (Session.js).
if (window.PUBLIC_PAGE && readStored("prismal_jwt") && !signedInNow()) {
  const LAST = Number(readStored("prismal_last_activity") || 0);
  const IDLE = LAST > 0 && Date.now() - LAST >= IDLE_SIGN_OUT_MS;
  if (IDLE || window.PAGE === "login") {
    endServerSession();
    clearSignedInData();
    writeSession("prismal_signed_out", IDLE ? "idle" : "expired");
  }
}

/* GROUP: Alarms (a calendar entry's alert with its Alarm switch on) */
// When an alarm's notification comes, the service worker (sw.js) tells every open page: it rings (Sounds.js) and shows a
// box over the page with the alarm's title and Stop, until Stop is tapped on one of them (it tells the others, OTHERS)
// or the notification is dismissed (sw.js says so). Stop closes the notification too. window.PrismalAlarm.ring() is the
// same, for a test.
window.PrismalAlarm = (function alarms() {
  let BOX = null;
  let TAG = "";
  let OTHERS = null; // The browser's other open pages, while it rings

  // Stop was tapped: here, and on every other page ringing for the same alarm
  function stopEverywhere() {
    if (OTHERS) OTHERS.postMessage(TAG);
    stop();
  }
  // Stop pressed on another open page stops this one's alarm too, when it's the same alarm
  function listenToOthers() {
    if (OTHERS || typeof BroadcastChannel !== "function") return;
    OTHERS = new BroadcastChannel("prismal_testing_alarm");
    OTHERS.onmessage = (EVENT) => { if (EVENT.data === TAG) stop(); };
  }

  function stop() {
    if (window.Sounds && Sounds.stopAlarm) Sounds.stopAlarm();
    if (BOX) BOX.remove();
    BOX = null;
    if (OTHERS) OTHERS.close();
    OTHERS = null;
    if (TAG && "serviceWorker" in navigator) {
      const CLOSING = TAG;
      navigator.serviceWorker.getRegistration().then(REGISTRATION => {
        if (REGISTRATION) return REGISTRATION.getNotifications({ tag: CLOSING }).then(LIST => LIST.forEach(NOTE => NOTE.close()));
      }).catch(() => {});
    }
    TAG = "";
  }

  function ring(MESSAGE) {
    TAG = MESSAGE.tag || "";
    listenToOthers();
    const HEARD = !!(window.Sounds && Sounds.startAlarm && Sounds.startAlarm());
    if (!BOX) {
      BOX = document.createElement("section");
      BOX.className = "alarmBox";
      BOX.setAttribute("role", "alertdialog");
      BOX.setAttribute("aria-labelledby", "alarmTitle");
      const TITLE = document.createElement("h2");
      TITLE.id = "alarmTitle";
      const BODY = document.createElement("p");
      BODY.className = "alarmBody";
      const HINT = document.createElement("p");
      HINT.className = "alarmHint";
      const STOP = document.createElement("button");
      STOP.type = "button";
      STOP.className = "budgetButton primary alarmStop";
      STOP.textContent = "Stop";
      STOP.addEventListener("click", stopEverywhere);
      BOX.append(TITLE, BODY, HINT, STOP);
      (window.ScreenLayer && ScreenLayer.notes ? ScreenLayer.notes : document.body).appendChild(BOX);
    }
    BOX.querySelector("h2").textContent = MESSAGE.title || "⏰ Alarm";
    BOX.querySelector(".alarmBody").textContent = MESSAGE.body || "";
    const HINT = BOX.querySelector(".alarmHint");
    HINT.textContent = HEARD ? "" : "Tap anywhere on the page to hear it.";
    HINT.hidden = HEARD;
    if (!HEARD) document.addEventListener("pointerdown", () => { HINT.hidden = true; }, { once: true, capture: true });
    BOX.querySelector(".alarmStop").focus({ preventScroll: true });
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (EVENT) => {
      const MESSAGE = EVENT.data || {};
      if (MESSAGE.type === "prismal-alarm") ring(MESSAGE);
      else if (MESSAGE.type === "prismal-alarm-stop" && (!MESSAGE.tag || MESSAGE.tag === TAG)) stop();
      else if (MESSAGE.type === "prismal-open") openNotified(MESSAGE.url);
    });
    // (Messages from the service worker wait until a page says it's listening)
    try { navigator.serviceWorker.startMessages(); } catch (ERR) {}
  }
  return { ring, stop };
})();

/* GROUP: A notification tapped while a page is open */
// sw.js sends where a tapped notification goes: Home, with the day, entry, or calendar entry it's about (Calendar
// Page.js openLinkedDay). Home with that budget open already opens it in place; any other page slides out to it.
function openNotified(ADDRESS) {
  let TARGET;
  try { TARGET = new URL(ADDRESS, location.origin); } catch { return; }
  if (TARGET.origin !== location.origin) return;
  const PARAMS = TARGET.searchParams;
  const ITEM = { day: PARAMS.get("day"), entry: PARAMS.get("entry"), event: PARAMS.get("event") };
  // (One about nothing in particular, like Settings' test notification: the page that's open stays as it is)
  if (!ITEM.day && !ITEM.event) return;
  const BUDGET = PARAMS.get("budget");
  const SAME_BUDGET = !BUDGET || (window.Budgets && String(window.Budgets.id()) === BUDGET);
  if (window.PAGE === "home" && SAME_BUDGET && typeof window.openLinkedItem === "function") {
    closeFloatingWindows();
    window.openLinkedItem(ITEM);
    return;
  }
  transitionTo(TARGET.pathname + TARGET.search);
}

/* GROUP: Missing images */
// An image that's missing or fails to load shows its words (its alt text) instead of a broken-image
// icon, so a button still says what it does.
function showMissingImage(IMG) {
  if (!IMG.alt || !IMG.isConnected) return;
  const STAND_IN = document.createElement("span");
  STAND_IN.className = `${IMG.className} missingImage`.trim();
  STAND_IN.textContent = IMG.alt;
  IMG.replaceWith(STAND_IN);
}

document.addEventListener("error", (EVENT) => {
  if (EVENT.target instanceof HTMLImageElement) showMissingImage(EVENT.target);
}, true);

/* GROUP: Steps for each kind of phone */
// Steps that differ from phone to phone (like adding an icon to the home screen) are in a .deviceGuide: one part per
// kind of device, each with data-device (the kinds it's for, like "pixel oneplus", or "other" for any kind without
// its own part) and a .deviceName heading. Without JavaScript every part shows, under its heading. With it, a list
// over them picks one, starting with the kind this device looks like, and the pick is kept on this device (for every
// guide on the site, signed in or not).
const DEVICES = [
  ["iphone", "iPhone or iPad"],
  ["samsung", "Samsung Galaxy"],
  ["pixel", "Google Pixel"],
  ["oneplus", "OnePlus"],
  ["motorola", "Motorola"],
  ["xiaomi", "Xiaomi, Redmi, or POCO"],
  ["android", "Another Android phone"],
  ["computer", "A computer"]
];
const DEVICE_KEY = "prismal_device";

// This device's name, which Change Logs keep with each change made here (their Added By): the one typed in Settings'
// Device Name, or the kind of device this is (like iPhone or Windows) until one is
const DEVICE_NAME_KEY = "prismal_device_name";
const DEVICE_NAME_MAX = LIMITS.deviceName;

// The kind of device this is, from its browser's name for it (Settings' Device Name box shows it when it's blank)
function guessDeviceName() {
  const AGENT = navigator.userAgent || "";
  if (/iPhone/.test(AGENT)) return "iPhone";
  if (/iPad/.test(AGENT) || (/Macintosh/.test(AGENT) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(AGENT)) return /Mobile/.test(AGENT) ? "Android phone" : "Android tablet";
  if (/Macintosh/.test(AGENT)) return "Mac";
  if (/Windows/.test(AGENT)) return "Windows";
  if (/CrOS/.test(AGENT)) return "Chromebook";
  if (/Linux/.test(AGENT)) return "Linux";
  return "A device";
}

// The names guessDeviceName gives: a change log's device that's one of them wasn't named by anyone (Budget Pages.js
// logAddedBy shows the account instead, for someone else's change)
const GUESSED_DEVICE_NAMES = ["iPhone", "iPad", "Android phone", "Android tablet", "Mac", "Windows", "Chromebook", "Linux", "A device"];

// The name changes made here are kept with: the one typed in Settings, or the kind of device
function thisDeviceName() {
  const KEPT = String(readStored(DEVICE_NAME_KEY) || "").replace(/\s+/g, " ").trim().slice(0, DEVICE_NAME_MAX);
  return KEPT || guessDeviceName();
}

// The kind of device this looks like (Chrome on Android hides the phone's model from its name, so that's asked for
// separately, see guessDeviceModel)
function guessDevice(MODEL = "") {
  const AGENT = `${navigator.userAgent} ${MODEL}`;
  if (/iPhone|iPad|iPod/.test(AGENT) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "iphone";
  if (!/Android/i.test(AGENT)) return "computer";
  if (/SM-|Samsung|Galaxy/i.test(AGENT)) return "samsung";
  if (/Pixel/i.test(AGENT)) return "pixel";
  if (/OnePlus/i.test(AGENT)) return "oneplus";
  if (/moto|Motorola/i.test(AGENT)) return "motorola";
  if (/Xiaomi|Redmi|POCO|MIUI|HyperOS/i.test(AGENT)) return "xiaomi";
  return "android";
}

// The kind picked on this device, or the one it looks like
function pickedDevice(MODEL = "") {
  const STORED = readStored(DEVICE_KEY);
  return DEVICES.some(([KEY]) => KEY === STORED) ? STORED : guessDevice(MODEL);
}

// Show one kind's part in every guide on the page
function showDevice(KEY) {
  document.querySelectorAll(".deviceGuide.isPicking").forEach((GUIDE) => {
    const SELECT = GUIDE.querySelector(".deviceSelect");
    if (SELECT) SELECT.value = KEY;
    const PARTS = [...GUIDE.children].filter(PART => PART.dataset.device);
    const forKey = (PART, K) => PART.dataset.device.split(/\s+/).includes(K);
    const SHOWN = PARTS.find(PART => forKey(PART, KEY)) || PARTS.find(PART => forKey(PART, "other")) || PARTS[0];
    PARTS.forEach(PART => { PART.hidden = PART !== SHOWN; });
  });
}

// A guide gets its list (once). Guides added to a page later call this too (window.DeviceGuides.wire).
function wireDeviceGuide(GUIDE) {
  if (GUIDE.classList.contains("isPicking")) return;
  GUIDE.classList.add("isPicking");
  const PICK = document.createElement("label");
  PICK.className = "deviceGuidePick";
  const SELECT = document.createElement("select");
  SELECT.className = "selectInput deviceSelect";
  for (const [KEY, NAME] of DEVICES) SELECT.append(new Option(NAME, KEY));
  PICK.append(Object.assign(document.createElement("span"), { textContent: "Steps for" }), SELECT);
  GUIDE.prepend(PICK);
  SELECT.addEventListener("change", () => {
    writeStored(DEVICE_KEY, SELECT.value);
    showDevice(SELECT.value);
  });
  showDevice(pickedDevice());
}

window.DeviceGuides = { wire: wireDeviceGuide };

// Chrome on Android can say the phone's model when asked, which picks Samsung, Pixel, and the rest more often
function guessDeviceModel() {
  if (readStored(DEVICE_KEY) || !navigator.userAgentData?.getHighEntropyValues || !document.querySelector(".deviceGuide")) return;
  navigator.userAgentData.getHighEntropyValues(["model"]).then(({ model }) => {
    if (model && !readStored(DEVICE_KEY)) showDevice(pickedDevice(model));
  }).catch(() => {});
}

/* GROUP: Logout only when signed in */
// Public pages (like the Privacy Policy) can be read signed out, and then there's nothing to log out of
function hideLogoutWhenSignedOut() {
  const LOGOUT = document.getElementById("logoutButton");
  if (LOGOUT) LOGOUT.hidden = !readStored("prismal_jwt");
}

/* GROUP: Wire after DOM is ready */
function onDOMReady(fn) {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fn, { once: true });
  } else {
    fn();
  }
}
/* GROUP: Floating help */
// A page's Help (a .helpView section, opened by its data-toggle button) floats over the page instead of
// pushing it around: × , Escape, or a tap outside closes it. It moves into the screen layer (above), out of the
// page's #transitionContainer, which is transformed and would make a fixed-position section scroll with the page. The
// dimmed backdrop under it stays in <body>, fixed over the whole window, so it still covers the page wherever the page is
// scrolled while the help is open (in the screen layer, pinned to the page, it would only cover where the help opened).
let OPEN_HELP = null;
const HELP_BACKDROP = document.createElement("div");
HELP_BACKDROP.className = "overlayBackdrop helpBackdrop";
HELP_BACKDROP.hidden = true;
document.body.appendChild(HELP_BACKDROP);

// A page's Help moves into the screen layer as a floating dialog, with its ×
function setupFloatingHelp(BUTTON, HELP) {
  SCREEN_LAYER.append(HELP);
  HELP.setAttribute("role", "dialog");
  HELP.setAttribute("aria-modal", "true");
  const CLOSE = document.createElement("button");
  CLOSE.type = "button";
  CLOSE.className = "panelClose helpClose";
  CLOSE.textContent = "×";
  CLOSE.setAttribute("aria-label", "Close help");
  CLOSE.addEventListener("click", () => closeHelp());
  HELP.prepend(CLOSE);
  HELP.helpButton = BUTTON;
  HELP.addEventListener("keydown", (EVENT) => keepTabInside(EVENT, HELP));
}

// A Help window a script makes (like a zoomed day's: Process Budget.js openDayHelp), floating like a page's. Its ? can be
// drawn again while it's closed, so the button it zooms out of (and back into) is the one tapped this time.
function openMadeHelp(HELP, BUTTON) {
  if (!HELP.helpButton) setupFloatingHelp(BUTTON, HELP);
  HELP.helpButton = BUTTON;
  openHelp(HELP);
}
window.openMadeHelp = openMadeHelp;

// Open a page's Help: it zooms out of its button, over a dimmed page
function openHelp(HELP) {
  OPEN_HELP = HELP;
  HELP.hidden = false;
  HELP_BACKDROP.hidden = false;
  HELP.scrollTop = 0;
  HELP.helpButton.setAttribute("aria-expanded", "true");
  HELP.querySelector(".helpClose").focus({ preventScroll: true });
  window.FloatingWindows.zoomOpen(HELP, HELP.helpButton);
  window.BackLayers.opened(HELP, () => closeHelp()); // (Back closes it: BACK)
}

// IMMEDIATE: no zoom back into the button (leaving the page)
function closeHelp(IMMEDIATE = false) {
  if (!OPEN_HELP) return;
  const HELP = OPEN_HELP;
  OPEN_HELP = null;
  HELP_BACKDROP.hidden = true;
  HELP.helpButton.setAttribute("aria-expanded", "false");
  const HIDE = () => { HELP.hidden = true; };
  // (A button drawn again while it was open is gone: there's nothing to go back into)
  if (IMMEDIATE || !HELP.helpButton.isConnected) {
    if (HELP.zoomAnimation) HELP.zoomAnimation.cancel();
    HELP.zoomAnimation = null;
    HIDE();
    return;
  }
  HELP.helpButton.focus({ preventScroll: true });
  window.FloatingWindows.zoomClose(HELP, HELP.helpButton, HIDE);
}

window.FloatingWindows.closeOnPageExit(() => closeHelp(true));

HELP_BACKDROP.addEventListener("click", () => closeHelp());
// Capture, so Escape closes the help and nothing under it (like an open panel)
window.addEventListener("keydown", (EVENT) => {
  if (EVENT.key !== "Escape" || !OPEN_HELP) return;
  EVENT.stopImmediatePropagation();
  closeHelp();
}, true);

onDOMReady(() => {
  // Buttons that show/hide a section; a page's Help floats over the page
  document.querySelectorAll("button[data-toggle]").forEach((btn) => {
    const TARGET = document.getElementById(btn.getAttribute("data-toggle"));
    if (TARGET && TARGET.classList.contains("helpView")) {
      setupFloatingHelp(btn, TARGET);
      btn.addEventListener("click", () => (OPEN_HELP === TARGET ? closeHelp() : openHelp(TARGET)));
      return;
    }
    btn.addEventListener("click", () => {
      const ELEMENT = toggleElement(btn.getAttribute("data-toggle"));
      if (ELEMENT) btn.setAttribute("aria-expanded", String(!ELEMENT.hidden));
    });
  });
  injectGlobalFooter();
  hideLogoutWhenSignedOut();
  document.querySelectorAll(".deviceGuide").forEach(wireDeviceGuide);
  guessDeviceModel();
  // Images that already failed before this script ran
  document.querySelectorAll("img").forEach((IMG) => {
    if (IMG.complete && IMG.naturalWidth === 0 && IMG.getAttribute("src")) showMissingImage(IMG);
  });
  const CONTAINER = getTransitionContainer();
  if (CONTAINER) {
    // The slide-in finished: the document scrolls again (and a page back from the back/forward cache shows whole)
    CONTAINER.addEventListener("transitionend", (EVENT) => {
      if (EVENT.target !== CONTAINER || IS_TRANSITION_ACTIVE) return;
      CONTAINER.style.clipPath = "";
      enableDocumentScroll();
    });
  }
});

/* #endregion 6) LINKS, SIGNING OUT, HELP, MISSING IMAGES */



/*======================================================================
 * FOOTER INJECTION (SHARED ACROSS ALL PAGES)
 *====================================================================*/

// The footer every page shares: the trademark note, the contact address (it can break onto a new line before the @,
// <wbr>, without a hidden character ending up in a copied address), and the Privacy Policy and How It Works links. A
// page's Help button moves into it, just under its line.
function injectGlobalFooter() {
  const CONTAINER = getTransitionContainer();
  if (!CONTAINER) return;

  // Prevent duplicate footers (important for bfcache/pageshow)
  if (CONTAINER.querySelector("footer[data-global-footer]")) return;

  const FOOTER = document.createElement("footer");
  FOOTER.setAttribute("data-global-footer", "true");

  FOOTER.innerHTML = `
    <hr>
        <p><span translate="no">Prismal Planning™</span> and its logo are trademarked</p>
        <p>Contact:
        <a href="mailto:admin@prismalplanning.org">
          admin<wbr>@prismalplanning.org
        </a>
        </p>
        <a href="/testing/privacy and terms.html">
          Privacy Policy & Terms of Use
        </a>
        <a href="/testing/how-it-works.html">
          How Prismal Planning Works
        </a>
  `;

  // The page's Help button goes just under the footer's line
  const HELP_BUTTON = CONTAINER.querySelector(".helpButton");
  if (HELP_BUTTON) {
    FOOTER.querySelector("hr").after(HELP_BUTTON);
    FOOTER.classList.add("hasHelp");
  }
  CONTAINER.appendChild(FOOTER);
}


/*======================================================================
 * #region CARDS (the standard every card follows)
 *====================================================================*/
// Every card on every page follows this, the way every date box follows the date picker's (Dates.js). A card is an
// element with the class budgetCard, and it needs:
//   - an id: its link (the page's address and #id), for Share and for Go To links;
//   - its heading (an h2 or h3 child, or a .sectionTitle), which names it in the Share window (data-card-name names it
//     instead, for a card whose heading isn't its name).
// data-fold on a card (or on a group of cards, like Settings' three) makes it fold open and shut by its heading, shut to
// start; this tab remembers which are open on each page. Tap and hold anywhere on the card (its words too, but not
// what has a tap or hold of its own: OWN_PRESS), or right-click it, for its Share window: its name, its page, its link,
// Copy, and Share. While it's held, the browser doesn't select its words or show its own menu, and the tap that ends a
// hold that opened Share does nothing else (it would zoom a calendar day). Home's info cards (Lowest and Bob, .infoCard
// with an id) share the same way; Bob's card is all one link, marked data-hold-shares so a hold on it shares the card. A
// link to a card (or to anything in one) opens it, and the groups around it, and scrolls to it once it's on the page,
// even when the page draws it later. Cards in windows, Help, and the icon pages (their links carry a key) have no Share.
const CARD_HOLD_MS = 550;        // How long a hold on a card takes to open Share
const CARD_HOLD_SLOP = 10;       // A hold that moves more than this many pixels is a scroll
const FOLDS_OPEN_KEY = "prismal_testing_folds_open"; // This tab's open folds: { "/page.html": [ids] }

// What has a tap or a hold of its own on a card (a hold there is its own, never the card's Share): buttons, boxes,
// links, and an entry's line or block (their quick menu), and anything dragged
const OWN_PRESS = "a:not([data-hold-shares]), button, input, select, textarea, label, summary, [contenteditable], [role='button'], [role='radio'], [role='checkbox'], [role='switch'], [role='slider'], [role='tab'], [role='option'], [role='menuitem'], .lineEntry, .fractalEvent, .timeBlock, .accountEntryButton, .prismHandle, [draggable='true']";

// The card a hold or right-click on TARGET is for, when it can be shared and TARGET has no tap or hold of its own
function shareableCard(TARGET) {
  if (!(TARGET instanceof Element)) return null;
  const CARD = TARGET.closest(".budgetCard, .infoCard");
  if (!CARD || !CARD.id) return null;
  const OWN = TARGET.closest(OWN_PRESS);
  if (OWN && CARD.contains(OWN)) return null;
  if (CARD.closest(".budgetPanel, .helpView, [data-no-share]")) return null;
  if (window.PAGE === "quick" || window.PAGE === "quickcal" || window.PAGE === "quicklists" || new URLSearchParams(location.search).has("key")) return null;
  return CARD;
}

// A card's name: its data-card-name, or its heading's words (without a fold's ›)
function cardName(CARD) {
  if (CARD.dataset.cardName) return CARD.dataset.cardName;
  const HEADING = CARD.querySelector(":scope > h2, :scope > h3, :scope > .sectionHead .sectionTitle, .sectionTitle, h2, h3");
  if (!HEADING) return "This card";
  const COPY = HEADING.cloneNode(true);
  COPY.querySelectorAll('[aria-hidden="true"], .foldSummary').forEach(PART => PART.remove());
  return COPY.textContent.replace(/\s+/g, " ").trim() || "This card";
}

// The page's name, as its header says it
function pageName() {
  const HEADING = document.querySelector("header h1");
  const TEXT = HEADING ? HEADING.textContent.replace(/\s+/g, " ").trim() : "";
  return TEXT || document.title.split("|")[0].trim() || "Prismal Planning";
}

let CARD_SHARED_AT = 0; // When a Share window last opened (a right-click and a held touch can both come from one hold)

// A card's Share window: what it is, where, its link, Copy, and Share (where the device has a share sheet). ORIGIN: what
// it grows out of and gives the focus back to when it closes (from the keyboard, what had the focus: the card itself
// can't take it)
function openCardShare(CARD, ORIGIN = CARD) {
  if (typeof BudgetUI === "undefined" || Date.now() - CARD_SHARED_AT < 800) return;
  CARD_SHARED_AT = Date.now();
  const NAME = cardName(CARD);
  const PAGE_NAME = pageName();
  const LINK = `${location.origin}${location.pathname}#${encodeURIComponent(CARD.id)}`;
  BudgetUI.openPanel({
    origin: ORIGIN,
    size: "small",
    title: "Share",
    build(FORM, PANEL) {
      FORM.addEventListener("submit", (EVENT) => EVENT.preventDefault());
      const ABOUT = BudgetUI.element("p", "panelText cardShareName");
      ABOUT.append(BudgetUI.noTranslate(BudgetUI.element("strong", "", NAME)), document.createTextNode(` on ${PAGE_NAME}`));
      const BOX = BudgetUI.element("input", "textInput linkInput");
      BOX.type = "text";
      BOX.readOnly = true;
      BOX.value = LINK;
      BOX.setAttribute("aria-label", `The link to ${NAME}`);
      BOX.addEventListener("focus", () => BOX.select());
      const BUTTONS = [{
        label: "Copy",
        kind: "primary",
        onClick: async () => {
          try {
            await navigator.clipboard.writeText(LINK);
            BudgetUI.showToast(`Copied the link to ${NAME}.`);
          } catch {
            BOX.select();
            BudgetUI.showToast("Couldn't copy it. Select the link and copy it yourself.", true);
          }
        }
      }];
      if (typeof navigator.share === "function") {
        BUTTONS.push({ label: "Share", onClick: async () => { try { await navigator.share({ title: `${NAME}, ${PAGE_NAME}`, url: LINK }); } catch {} } });
      }
      BUTTONS.push({ label: "Close", onClick: () => PANEL.close() });
      FORM.append(ABOUT, BudgetUI.element("p", "panelHint", "Opening the link scrolls straight to this card. Whoever opens it signs in to see what's on it."), BOX, BudgetUI.buttonRow(BUTTONS));
    }
  });
}

let CARD_HOLD_CLICK = 0; // (Until when the tap that ends a hold that opened Share is swallowed)
// A hold's Share opening: the words it selected let go, and the tap that ends the hold is swallowed (CARD_HOLD_CLICK)
function shareHeldCard(CARD) {
  window.getSelection?.()?.removeAllRanges();
  CARD_HOLD_CLICK = Date.now() + 900;
  openCardShare(CARD);
}
document.addEventListener("click", (EVENT) => {
  if (Date.now() > CARD_HOLD_CLICK) return;
  CARD_HOLD_CLICK = 0;
  EVENT.preventDefault();
  EVENT.stopImmediatePropagation();
}, true);

// Right-click on a card (and a long press on Android, which the browser sends the same way). One something on the card
// took for its own (an entry's quick menu) is left alone.
document.addEventListener("contextmenu", (EVENT) => {
  if (EVENT.defaultPrevented) return;
  const CARD = shareableCard(EVENT.target);
  if (!CARD) return;
  EVENT.preventDefault();
  if (EVENT.button === 2) openCardShare(CARD);
  else shareHeldCard(CARD);
});

// A touch held on a card (iPhones send no right-click for one). While it's held, the card's words can't be selected and
// the browser's own menu doesn't open (.isHolding).
let CARD_HOLD = null; // { id, x, y, timer, card }
// A touch something on the card took for its own hold, though it landed on what has none (Budget UI.js wireQuickMenus:
// an entry's line on a calendar day that isn't zoomed, which takes no touches, so the touch lands on its day)
const TAKEN_HOLDS = new WeakSet();
window.takeHold = (EVENT) => TAKEN_HOLDS.add(EVENT);
// A hold that ends (let go, moved, or scrolled) opens nothing
function endCardHold() {
  if (CARD_HOLD) {
    clearTimeout(CARD_HOLD.timer);
    CARD_HOLD.card.classList.remove("isHolding");
  }
  CARD_HOLD = null;
}
document.addEventListener("pointerdown", (EVENT) => {
  endCardHold();
  if (EVENT.pointerType === "mouse" || !EVENT.isPrimary || TAKEN_HOLDS.has(EVENT)) return;
  const CARD = shareableCard(EVENT.target);
  if (!CARD) return;
  CARD.classList.add("isHolding");
  CARD_HOLD = { id: EVENT.pointerId, x: EVENT.clientX, y: EVENT.clientY, card: CARD, timer: setTimeout(() => { endCardHold(); shareHeldCard(CARD); }, CARD_HOLD_MS) };
}, { passive: true });
document.addEventListener("pointermove", (EVENT) => {
  if (CARD_HOLD && EVENT.pointerId === CARD_HOLD.id && Math.hypot(EVENT.clientX - CARD_HOLD.x, EVENT.clientY - CARD_HOLD.y) > CARD_HOLD_SLOP) endCardHold();
}, { passive: true });
for (const TYPE of ["pointerup", "pointercancel"]) document.addEventListener(TYPE, endCardHold, { passive: true });
window.addEventListener("scroll", endCardHold, { passive: true });

// The keyboard's menu key (or Shift+F10) anywhere in a card that can be shared, except in a box being typed in
document.addEventListener("keydown", (EVENT) => {
  if (EVENT.key !== "ContextMenu" && !(EVENT.key === "F10" && EVENT.shiftKey)) return;
  const TARGET = EVENT.target;
  if (!(TARGET instanceof Element) || TARGET.matches("input, textarea, select, [contenteditable]")) return;
  const CARD = shareableCard(TARGET.closest(".budgetCard"));
  if (!CARD) return;
  EVENT.preventDefault();
  openCardShare(CARD, TARGET);
});

// This tab's open folds on this page
function openFoldIds() {
  try {
    const KEPT = JSON.parse(sessionStorage.getItem(FOLDS_OPEN_KEY) || "{}");
    return Array.isArray(KEPT[location.pathname]) ? KEPT[location.pathname] : [];
  } catch {
    return [];
  }
}
// Keep a fold open (or shut) in this tab's list for this page
function keepFoldOpen(ID, OPEN) {
  if (!ID) return;
  try {
    const KEPT = JSON.parse(sessionStorage.getItem(FOLDS_OPEN_KEY) || "{}");
    const IDS = (Array.isArray(KEPT[location.pathname]) ? KEPT[location.pathname] : []).filter(OTHER => OTHER !== ID);
    KEPT[location.pathname] = OPEN ? [...IDS, ID] : IDS;
    sessionStorage.setItem(FOLDS_OPEN_KEY, JSON.stringify(KEPT));
  } catch {}
}

// A fold open or shut: its heading's button says which, and everything after the heading hides while it's shut
function showFold(FOLD, OPEN, KEEP = true) {
  FOLD.classList.toggle("isFolded", !OPEN);
  FOLD.querySelector(":scope > .foldHeading .foldToggle")?.setAttribute("aria-expanded", String(OPEN));
  if (KEEP) keepFoldOpen(FOLD.id, OPEN);
  if (OPEN) FOLD.dispatchEvent(new CustomEvent("fold:open", { bubbles: true }));
}

// Make a data-fold card (or group) fold by its heading: the heading's words go in a button, with a › that turns down
// while it's open
function wireFold(FOLD) {
  if (FOLD.dataset.foldWired) return;
  const HEADING = FOLD.querySelector(":scope > h2, :scope > h3");
  if (!HEADING) return;
  FOLD.dataset.foldWired = "1";
  HEADING.classList.add("foldHeading");
  const TOGGLE = document.createElement("button");
  TOGGLE.type = "button";
  TOGGLE.className = "foldToggle";
  if (FOLD.id) TOGGLE.setAttribute("aria-controls", FOLD.id);
  const TITLE = document.createElement("span");
  TITLE.className = "foldTitle";
  TITLE.append(...HEADING.childNodes);
  const CHEVRON = document.createElement("span");
  CHEVRON.className = "foldChevron";
  CHEVRON.textContent = "›";
  CHEVRON.setAttribute("aria-hidden", "true");
  TOGGLE.append(TITLE, CHEVRON);
  HEADING.replaceChildren(TOGGLE);
  TOGGLE.addEventListener("click", () => showFold(FOLD, FOLD.classList.contains("isFolded")));
  showFold(FOLD, FOLD.dataset.fold === "open" || openFoldIds().includes(FOLD.id), false);
}
// Every data-fold card and group in ROOT (the page, to start)
function wireFolds(ROOT = document) {
  ROOT.querySelectorAll("[data-fold]").forEach(wireFold);
}
wireFolds();

// Open every fold around a spot (and the spot itself, when it's a fold), then scroll to it
function revealSpot(SPOT) {
  for (let FOLD = SPOT.closest("[data-fold]"); FOLD; FOLD = FOLD.parentElement?.closest("[data-fold]")) {
    wireFold(FOLD);
    if (FOLD.classList.contains("isFolded")) showFold(FOLD, true);
  }
  SPOT.scrollIntoView();
}

const MOVED_ON = ["pointerdown", "wheel", "touchmove", "keydown"]; // What says the person has moved on (showSpotWhenDrawn)

// A #spot in the address: shown once it's on the page. A card drawn after the page loads is waited for until it's drawn,
// or until the person moves on first (scrolls, taps, or types: jumping to it then would pull the page out from under
// them), or the page is left.
function showSpotWhenDrawn(ID) {
  const FIND = () => {
    try { return document.getElementById(decodeURIComponent(ID)); } catch { return null; }
  };
  const NOW = FIND();
  if (NOW) return revealSpot(NOW);
  const STOP = () => {
    WATCH.disconnect();
    MOVED_ON.forEach(KIND => window.removeEventListener(KIND, STOP, true));
    window.removeEventListener("pagehide", STOP);
  };
  const WATCH = new MutationObserver(() => {
    const SPOT = FIND();
    if (!SPOT) return;
    STOP();
    // (After the page's own drawing has settled, so what's drawn above it doesn't push it down again)
    requestAnimationFrame(() => revealSpot(SPOT));
  });
  WATCH.observe(document.body, { childList: true, subtree: true });
  MOVED_ON.forEach(KIND => window.addEventListener(KIND, STOP, { capture: true, passive: true }));
  window.addEventListener("pagehide", STOP);
}

// A link to a spot on this same page (Settings' Go To) opens the folds around it before the browser scrolls there
document.addEventListener("click", (EVENT) => {
  const LINK = EVENT.target.closest?.('a[href^="#"]');
  if (!LINK || LINK.classList.contains("skipLink")) return;
  let SPOT = null;
  try { SPOT = document.getElementById(decodeURIComponent(LINK.getAttribute("href").slice(1))); } catch {}
  if (SPOT && SPOT.closest("[data-fold]")) {
    EVENT.preventDefault();
    revealSpot(SPOT);
    try { history.replaceState(history.state, "", `#${SPOT.id}`); } catch {}
  }
}, true);

// This page's address with another #spot, reached without the page loading again (typed or pasted in, a link with the
// page's whole address, Back and Forward): it opens and comes into view like one the page loaded with (not a sign-in's
// #name=value)
window.addEventListener("hashchange", () => {
  const ID = location.hash.slice(1);
  if (ID && !ID.includes("=")) showSpotWhenDrawn(ID);
});

/* #endregion CARDS */


/*======================================================================
 * #region ACCESSIBILITY (keyboards and screen readers)
 *====================================================================*/
// What every page shares. Future Proofing's Accessibility section says what a new control or page needs.

// The Tab key at either end of a floating window (BOX) goes around to its other end, so it stays in the window
function keepTabInside(EVENT, BOX) {
  if (EVENT.key !== "Tab") return;
  const STOPS = [...BOX.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex="0"]')].filter(EL => !EL.disabled && EL.getClientRects().length > 0 && !EL.closest("[hidden], [inert]"));
  if (STOPS.length === 0) return;
  const FIRST = STOPS[0];
  const LAST = STOPS[STOPS.length - 1];
  if (EVENT.shiftKey && (document.activeElement === FIRST || document.activeElement === BOX)) {
    EVENT.preventDefault();
    LAST.focus();
  } else if (!EVENT.shiftKey && document.activeElement === LAST) {
    EVENT.preventDefault();
    FIRST.focus();
  }
}

// A link past the header for the Tab key, and the page's first heading when the page has none showing (Home and the login page's
// are their logos)
function setUpAccessibility() {
  const MAIN = document.querySelector("main");
  if (MAIN) {
    MAIN.id = MAIN.id || "mainContent";
    MAIN.tabIndex = -1;
    const SKIP = document.createElement("a");
    SKIP.className = "skipLink";
    SKIP.href = `#${MAIN.id}`;
    SKIP.textContent = "Skip to the page";
    SKIP.addEventListener("click", (EVENT) => {
      EVENT.preventDefault();
      MAIN.focus({ preventScroll: false });
    });
    document.body.prepend(SKIP);
  }
  document.getElementById("constellations")?.setAttribute("aria-hidden", "true");
  NOTE_LIST.setAttribute("role", "region");
  NOTE_LIST.setAttribute("aria-label", "Messages");
  const HAS_HEADING = [...document.querySelectorAll("h1")].some(HEADING => HEADING.getClientRects().length > 0);
  const LOGO = HAS_HEADING ? null : document.querySelector("header .logo");
  if (LOGO) {
    LOGO.setAttribute("role", "heading");
    LOGO.setAttribute("aria-level", "1");
  }
}
setUpAccessibility();

document.addEventListener("keydown", (EVENT) => {
  if (EVENT.defaultPrevented || EVENT.ctrlKey || EVENT.metaKey || EVENT.altKey) return;
  const TARGET = EVENT.target;
  if (!(TARGET instanceof Element)) return;
  // Enter or Space on something that acts like a button but isn't one (a day, its entries, a table row, a box that opens out)
  if ((EVENT.key === "Enter" || EVENT.key === " ") && TARGET.matches('[role="button"]:not(button, a), [data-pressable]')) {
    EVENT.preventDefault();
    TARGET.click();
    return;
  }
  // The arrow keys move through a set of radio buttons (Cost or Gain, a theme, an account's kind), picking the next
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(EVENT.key) || TARGET.getAttribute("role") !== "radio") return;
  const GROUP = TARGET.closest('[role="radiogroup"]');
  if (!GROUP) return;
  const CHOICES = [...GROUP.querySelectorAll('[role="radio"]')].filter(CHOICE => !CHOICE.disabled);
  const STEP = EVENT.key === "ArrowLeft" || EVENT.key === "ArrowUp" ? -1 : 1;
  const NEXT = CHOICES[(CHOICES.indexOf(TARGET) + STEP + CHOICES.length) % CHOICES.length];
  EVENT.preventDefault();
  EVENT.stopPropagation();
  NEXT.focus();
  NEXT.click();
}, false);

// A button, box, or switch turned off while its change saves lets go of the keyboard (the browser leaves it on the page
// itself, so the next Tab starts over at the top): once it's turned on again, with the keyboard still nowhere, the
// keyboard goes back to it. (Leaving it for nothing, a click on the page's background, forgets it.)
let KEYBOARD_PLACE = null;
document.addEventListener("focusin", (EVENT) => { KEYBOARD_PLACE = EVENT.target; });
document.addEventListener("focusout", (EVENT) => {
  if (!EVENT.relatedTarget && !EVENT.target.disabled) KEYBOARD_PLACE = null;
});
new MutationObserver((CHANGES) => {
  const PLACE = KEYBOARD_PLACE;
  if (!PLACE || PLACE.disabled || !PLACE.isConnected || !CHANGES.some(CHANGE => CHANGE.target === PLACE)) return;
  if (document.activeElement && document.activeElement !== document.body) return;
  PLACE.focus({ preventScroll: true });
}).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["disabled"] });
/* #endregion ACCESSIBILITY */

/*======================================================================
 * #region BACK (the browser's back: Android's back gesture or button, an iPhone's swipe in from the edge)
 *====================================================================*/
// Back does what the page itself would:
//   1. With a floating window open (a window, Help, Search, Share, an entry's quick menu), it closes the top one. Each
//      adds an entry of its own to the tab's history as it opens (BackLayers.opened), which Back takes off; one closed
//      another way (its ×, Escape, a tap outside it) takes its own entry off (BACK_IGNORE: that's only bookkeeping).
//   2. Otherwise, on a page with a way back of its own (backTarget: a Menu page's Back, Quick Budget's Back, and in a
//      home screen icon's app, the icon's page it opened on), the page slides out: to the page before it in this tab,
//      when there's one of the site's (the browser's own back, once the slide is done), or else to its way back, in
//      place of this page. That takes an entry too (the guard), added with the first tap or key on the page, since
//      browsers skip entries a page adds without one.
// Each entry is marked with how deep it is (history.state: the guard or the first window 1, the next 2, and so on), so
// the page knows where it is when Back or Forward shows it again. Leaving the page while windows are open, the next page
// takes the top one's entry (transitionTo), and a page shown again on an entry deeper than what it has open goes back
// to the one it needs.
const HISTORY_BACK = "history:back";
const BACK_KEY = "prismalBack";
const BACK_LAYERS = []; // The open windows with entries, bottom to top: { el, close, observer }
let BACK_DEPTH = 0;     // How deep the entry showing is (0: the page's own)
let BACK_GUARD = false; // Whether the first entry is the guard (not a window's)
let BACK_IGNORE = 0;    // Moves the page made itself, whose popstate is only bookkeeping
let BACK_OWED = 0;      // Entries of closed windows still to take off (together, once this task is done)
let BACK_HREF = location.href; // The address of the entry showing, as it was added or shown (see popstate)

// How deep an entry is (its history.state)
const depthOf = (STATE) => (STATE && STATE[BACK_KEY] ? Number(STATE.depth) || 0 : 0);

// Where this page goes back to when the tab has no page of the site's before it (null: nowhere of its own)
function backTarget() {
  if (window.PAGE === "login" || window.FRONT_PAGE || window.PUBLIC_PAGE && !ICON_PAGE) return null;
  const QUICK_BACK = document.getElementById("quickBack");
  if (QUICK_BACK && !QUICK_BACK.hidden && QUICK_BACK.getAttribute("href")) return QUICK_BACK.getAttribute("href");
  if (ICON_PAGE) return null; // (An icon's page is where its app starts)
  const OWN_BACK = ["menuBack", "homeBack", "normalBack"].map(ID => document.getElementById(ID)).find(LINK => LINK && !LINK.hidden && LINK.getAttribute("href"));
  if (OWN_BACK) return OWN_BACK.getAttribute("href");
  const APP = RUNNING_AS_APP ? readSession(QUICK_APP_KEY) : null;
  return APP || null;
}

// Is there one of the site's pages before this one in the tab? (The Navigation API knows; without it, the page that
// opened this one being the site's, with an entry behind, is as close as it gets)
function siteEntryBehind() {
  const NAV = window.navigation;
  if (NAV && NAV.currentEntry && typeof NAV.canGoBack === "boolean") return NAV.canGoBack;
  return history.length > 1 && getReferrerInfo().IS_INTERNAL_REFERRER;
}

// A new entry, one deeper
function pushBackEntry() {
  try {
    history.pushState({ [BACK_KEY]: true, depth: BACK_DEPTH + 1 }, "", location.href);
    BACK_DEPTH++;
    BACK_HREF = location.href;
  } catch {}
}

// The page's own way back (Back went past every window and the guard). An icon's page with its Back showing goes where
// that does (the page the app came back from), whatever the tab has before it.
function goBackFromPage() {
  if (IS_TRANSITION_ACTIVE) return;
  const TARGET = backTarget();
  if (ICON_PAGE && TARGET) transitionTo(TARGET, true);
  else if (siteEntryBehind()) transitionTo(HISTORY_BACK);
  else if (TARGET) transitionTo(TARGET, true);
}

// Closed windows' entries come off, all at once
function settleBackEntries() {
  if (BACK_OWED <= 0) return;
  const STEPS = Math.min(BACK_OWED, BACK_DEPTH - (BACK_GUARD ? 1 : 0) - BACK_LAYERS.length);
  BACK_OWED = 0;
  if (STEPS <= 0) return;
  BACK_IGNORE++;
  history.go(-STEPS);
}

// A window that's gone (closed, hidden, or taken off the page)
const layerGone = (EL) => !EL.isConnected || EL.hidden || EL.classList.contains("isClosing");

// A window closed another way: its entry comes off (with any other window closed in the same moment)
function layerClosed(LAYER) {
  LAYER.observer.disconnect();
  const AT = BACK_LAYERS.indexOf(LAYER);
  if (AT === -1) return;
  BACK_LAYERS.splice(AT, 1);
  BACK_OWED++;
  queueMicrotask(settleBackEntries);
}

window.BackLayers = {
  // EL (a floating window) just opened: Back closes it with CLOSE()
  opened(EL, CLOSE) {
    if (!EL || BACK_LAYERS.some(LAYER => LAYER.el === EL)) return;
    const LAYER = { el: EL, close: CLOSE };
    LAYER.observer = new MutationObserver(() => { if (layerGone(EL)) layerClosed(LAYER); });
    LAYER.observer.observe(EL, { attributes: true, attributeFilter: ["class", "hidden"] });
    if (EL.parentNode) LAYER.observer.observe(EL.parentNode, { childList: true });
    BACK_LAYERS.push(LAYER);
    pushBackEntry();
  },
  // The page is being left: its windows' entries stay (the next page takes the top one's place). Says whether a window
  // had an entry.
  leaving() {
    const HAD = BACK_LAYERS.length > 0;
    BACK_LAYERS.splice(0).forEach(LAYER => LAYER.observer.disconnect());
    BACK_OWED = 0;
    return HAD;
  }
};

window.addEventListener("popstate", (EVENT) => {
  // A link to a spot on this page that the browser follows itself (the skip link, a #spot outside a fold, one typed in)
  // adds an entry of the browser's own, with no state, and says so the way it says a step back: it's no step back, so
  // it's marked as deep as the entry it came from, and nothing closes or leaves
  if (!(EVENT.state && EVENT.state[BACK_KEY]) && location.href !== BACK_HREF) {
    try { history.replaceState({ [BACK_KEY]: true, depth: BACK_DEPTH }, "", location.href); } catch {}
    BACK_HREF = location.href;
    return;
  }
  BACK_HREF = location.href;
  const DEPTH = depthOf(EVENT.state);
  const STEPS = BACK_DEPTH - DEPTH;
  BACK_DEPTH = DEPTH;
  if (BACK_GUARD && DEPTH === 0) BACK_GUARD = false;
  if (BACK_IGNORE > 0) {
    BACK_IGNORE--;
    return;
  }
  // (Forward is the browser's own)
  for (let STEP = 0; STEP < STEPS; STEP++) {
    const TOP = BACK_LAYERS.pop();
    if (TOP) {
      TOP.observer.disconnect();
      try { TOP.close(); } catch (ERROR) { console.warn("Couldn't close a window for Back:", ERROR); }
      continue;
    }
    goBackFromPage();
    break;
  }
});

// The guard, with the first tap or key on a page that has a way back of its own (or whose tab has a page of the site's
// before it, so Back slides)
function addBackGuard() {
  if (BACK_GUARD || BACK_DEPTH !== 0 || BACK_LAYERS.length > 0 || IS_TRANSITION_ACTIVE) return;
  if (!backTarget() && !(siteEntryBehind() && document.getElementById("menuBack"))) return;
  BACK_GUARD = true;
  pushBackEntry();
}
for (const TYPE of ["pointerup", "keydown"]) document.addEventListener(TYPE, addBackGuard, { capture: true, passive: true });

// Shown (loaded, or brought back by Back or Forward): where the entry showing is, and an entry deeper than the page has
// open (its windows closed as the page was left) goes back to the one it needs
function placeBackEntry() {
  BACK_HREF = location.href;
  BACK_DEPTH = depthOf(history.state);
  BACK_GUARD = BACK_DEPTH >= 1 && !!(backTarget() || document.getElementById("menuBack"));
  const NEEDED = BACK_GUARD ? 1 : 0;
  if (BACK_DEPTH > NEEDED) {
    BACK_IGNORE++;
    history.go(NEEDED - BACK_DEPTH);
  }
}
placeBackEntry();
window.addEventListener("pageshow", (EVENT) => { if (EVENT.persisted) placeBackEntry(); });
/* #endregion BACK */

/*======================================================================
 * #region TABS (Home and the three pages the account picked, at the top of each of them)
 *====================================================================*/
// Home is always the first tab; the other three are the account's pick in Settings (Front Page Tabs, kept with the
// account: the API's themes.js), Kitchen, Lists, and Bob to start. A page that's a tab has the tabs at its top, with its
// info card (its icon, name, and what it's for) squeezed in beside them, and Snapshot and Menu in its header. Any other
// page is one of the Menu's, with its info card across the top and Back and Home in its header, and the Menu lists it.
// The pages are written the way they start (Kitchen, Lists, and Bob as tabs), and arrangeTabs moves things around for
// the account's pick, before the page shows. Each page's info card is in its markup (data-page-info) or made here from
// PAGE_INFO. This device keeps a copy of the pick (Boot.js TABS_KEY), so the next page knows it before it loads; the
// budget's load brings the account's (PageTabs.take).
const PAGE_INFO = {
  home: { name: "Home", href: "/testing/", icon: "/Resources/Icons/Home.webp" },
  recipes: { name: "Kitchen", href: "/testing/menu/recipes.html", icon: "/Resources/Icons/Recipes.svg", about: "Your Pantry, your recipes, and the foods you use" },
  lists: { name: "Lists", href: "/testing/menu/lists.html", icon: "/Resources/Icons/Lists.svg", about: "Shopping and anything else to keep track of, in groups" },
  bob: { name: "Bob", href: "/testing/menu/bob.html", icon: "/Resources/Bob.webp", picture: true, about: "What to keep in mind, worked out from your budget" },
  recurring: { name: "Recurring Entries", short: "Recurring", href: "/testing/menu/recurring.html", icon: "/Resources/Icons/Recurring.webp", about: "Everything that repeats: your paychecks and bills, your calendar entries, and your meals" },
  accounts: { name: "Equity", href: "/testing/menu/accounts.html", icon: "/Resources/Icons/Accounts.webp", about: "Savings, cash, loans, and cards outside your budget's account, and what they'll have in six months" },
  spreadsheets: { name: "Budgets, Calendars & Spreadsheets", short: "Budgets", href: "/testing/menu/spreadsheets.html", icon: "/Resources/Icons/Calendar.webp", about: "Your budgets and calendar fractals, and connecting a spreadsheet's bills or the calendar your shifts are on" },
  calculator: { name: "Paycheck Calculator", short: "Paycheck", href: "/testing/menu/calculator.html", icon: "/Resources/Icons/Wallet.webp", about: "Take-home pay from your hours and taxes" },
  payments: { name: "Accrual Calculator", short: "Accrual", href: "/testing/menu/payments.html", icon: "/Resources/Icons/Accounts.webp", about: "When a loan or card is paid off, or savings reach a goal, and what paying extra does" },
  logs: { name: "Change Logs", short: "Logs", href: "/testing/menu/logs.html", icon: "/Resources/Icons/Undo.webp", about: "Every change to your budget" },
  business: { name: "Business", href: "/testing/menu/business.html", icon: "/Resources/Icons/Wallet.webp", about: "Revenue, expenses, profit, assets, taxes, and what each owner put in and took out, year by year" },
  taxes: { name: "Taxes", href: "/testing/menu/taxes.html", icon: "/Resources/Bob.webp", picture: true, about: "Bob's questions about your year, then a step-by-step plan for filing your taxes" },
  settings: { name: "Settings", href: "/testing/settings.html", icon: "/Resources/Icons/Settings.webp", about: "Reminders, budgets, Quick Budget and Quick Calendar icons, sounds, themes, and your account" }
};
const TAB_CHOICES = Array.isArray(window.TAB_CHOICES) ? window.TAB_CHOICES : Object.keys(PAGE_INFO).filter(PAGE => PAGE !== "home");
const DEFAULT_TABS = Array.isArray(window.DEFAULT_TABS) ? window.DEFAULT_TABS : ["recipes", "lists", "bob"];

// An element with its class and words
function tabsElement(TAG, CLASS, TEXT = "") {
  const EL = document.createElement(TAG);
  if (CLASS) EL.className = CLASS;
  if (TEXT) EL.textContent = TEXT;
  return EL;
}

// A picture of the site's, at its fingerprinted address
function tabsImage(PATH, CLASS) {
  const IMG = tabsElement("img", CLASS);
  IMG.src = window.assetUrl ? window.assetUrl(PATH) : PATH;
  IMG.alt = "";
  return IMG;
}

// The tabs, with this page's showing
function drawTabs(NAV) {
  NAV.className = "pageTabs";
  NAV.setAttribute("aria-label", "Budget pages");
  NAV.replaceChildren(...BUDGET_TABS.map((PAGE) => {
    const INFO = PAGE_INFO[PAGE];
    const TAB = tabsElement("a", "pageTab");
    TAB.href = INFO.href;
    if (PAGE === window.PAGE) TAB.setAttribute("aria-current", "page");
    TAB.append(tabsImage(INFO.icon, `tabIcon${INFO.picture ? " tabPicture" : ""}`), tabsElement("span", "", INFO.short || INFO.name));
    return TAB;
  }));
}

// A page's info card, made from PAGE_INFO (for a page whose markup has none)
function makeInfoCard(PAGE) {
  const INFO = PAGE_INFO[PAGE];
  const CARD = tabsElement("div", "controlsCard pageControls pageInfo");
  CARD.dataset.pageInfo = "";
  const HEADER = tabsElement("div", "cardHeader");
  const ICON = tabsElement("span", `cardIcon${INFO.picture ? " pictureIcon" : ""}`);
  ICON.append(tabsImage(INFO.icon, ""));
  const HEADING = tabsElement("div", "cardHeading");
  HEADING.append(tabsElement("h2", "cardTitle", INFO.name), tabsElement("p", "cardSubtitle", INFO.about));
  HEADER.append(ICON, HEADING);
  CARD.append(HEADER);
  return CARD;
}

// The header's buttons: Snapshot and Menu on a tab, Back (#menuBack) and Home on the Menu's pages, then Logout
function setHeaderButtons(AS_TAB) {
  const NAV = document.querySelector("header .navButtons");
  const LOGOUT = NAV && NAV.querySelector(".logoutButton");
  if (!NAV || !LOGOUT || (AS_TAB ? !NAV.querySelector("#menuBack") : !!NAV.querySelector("#menuBack"))) return;
  const BUTTON = ([HREF, ICON, LABEL, ID]) => {
    const LINK = tabsElement("a", "navButton");
    LINK.href = HREF;
    if (ID) LINK.id = ID;
    LINK.append(tabsImage(ICON, "navIcon"), tabsElement("span", "", LABEL));
    return LINK;
  };
  const BUTTONS = AS_TAB
    ? [["/testing/snapshot.html", "/Resources/Icons/Snapshot.svg", "Snapshot"], ["/testing/menu/", "/Resources/Icons/Menu.webp", "Menu"]]
    : [["/testing/menu/", "/Resources/Icons/BackNav.webp", "Back", "menuBack"], ["/testing/", "/Resources/Icons/HomeNav.webp", "Home"]];
  NAV.replaceChildren(...BUTTONS.map(BUTTON), LOGOUT);
  NAV.setAttribute("aria-label", AS_TAB ? "Snapshot, menu, and logout" : "Pages");
}

// The Menu: a link for each page that isn't a tab (the ones its markup leaves out, like Kitchen, made from PAGE_INFO),
// and none for the tabs
function arrangeMenuLinks() {
  const LINKS = document.querySelector(".menuLinks");
  if (!LINKS) return;
  const SETTINGS = LINKS.querySelector('a.menuLink[href="/testing/settings.html"]');
  for (const PAGE of TAB_CHOICES) {
    const INFO = PAGE_INFO[PAGE];
    let LINK = LINKS.querySelector(`a.menuLink[href="${INFO.href}"]`);
    if (!LINK && !BUDGET_TABS.includes(PAGE)) {
      LINK = tabsElement("a", "menuLink");
      LINK.href = INFO.href;
      LINK.dataset.tabPage = PAGE;
      // (Bob's has his picture beside his name, like Taxes')
      const NAME = tabsElement("span", INFO.picture ? "menuLinkName hasPicture" : "menuLinkName", INFO.picture ? "" : INFO.name);
      if (INFO.picture) NAME.append(tabsImage(INFO.icon, "menuLinkPicture"), tabsElement("span", "", INFO.name));
      LINK.append(NAME, tabsElement("span", "menuLinkAbout", INFO.about));
      LINKS.insertBefore(LINK, SETTINGS);
    }
    if (!LINK) continue;
    // (Business keeps its own hiding while Business Mode is off: Budgets.js)
    if (BUDGET_TABS.includes(PAGE)) LINK.dataset.isTab = "";
    else delete LINK.dataset.isTab;
  }
}

// This page laid out for the tabs (see above)
function arrangeTabs() {
  arrangeMenuLinks();
  const PAGE = window.PAGE;
  const MAIN = document.querySelector("#transitionContainer main") || document.querySelector("main");
  if (!MAIN || !PAGE_INFO[PAGE] || window.PUBLIC_PAGE) return;
  // (Home is always a tab, with its own buttons beside them)
  if (PAGE === "home") {
    const HOME_TABS = MAIN.querySelector(":scope > .pageTop > .pageTabs");
    if (HOME_TABS) drawTabs(HOME_TABS);
    return;
  }
  const IS_TAB = BUDGET_TABS.includes(PAGE);
  let TOP = MAIN.querySelector(":scope > .pageTop");
  let INFO = MAIN.querySelector("[data-page-info]");
  if (!INFO) {
    INFO = makeInfoCard(PAGE);
    MAIN.prepend(INFO);
  }
  if (IS_TAB) {
    if (!TOP) {
      TOP = tabsElement("div", "pageTop");
      MAIN.prepend(TOP);
    }
    const NAV = TOP.querySelector(":scope > .pageTabs") || tabsElement("nav");
    drawTabs(NAV);
    TOP.prepend(NAV);
    if (INFO.parentElement !== TOP) TOP.append(INFO);
  } else if (TOP) {
    TOP.before(INFO);
    TOP.remove();
  }
  document.documentElement.classList.toggle("isTabPage", IS_TAB);
  setHeaderButtons(IS_TAB);
}
onDOMReady(arrangeTabs);

window.PageTabs = {
  info: PAGE_INFO,
  choices: TAB_CHOICES,
  defaults: DEFAULT_TABS,
  // The three after Home
  picked: () => BUDGET_TABS.slice(1),
  // The account's pick (null for the site's own), from the budget's load or Settings: this device keeps it, and this page
  // is laid out again when it's changed
  take(LIST) {
    const TABS = Array.isArray(LIST) && LIST.length === 3 && LIST.every(PAGE => TAB_CHOICES.includes(PAGE)) && new Set(LIST).size === 3 ? LIST : DEFAULT_TABS;
    try {
      if (TABS === DEFAULT_TABS) localStorage.removeItem(window.TABS_KEY || "prismal_testing_tabs");
      else localStorage.setItem(window.TABS_KEY || "prismal_testing_tabs", JSON.stringify(TABS));
    } catch {}
    if (JSON.stringify(TABS) === JSON.stringify(BUDGET_TABS.slice(1))) return;
    BUDGET_TABS.splice(1, BUDGET_TABS.length - 1, ...TABS);
    MENU_PAGES.splice(0, MENU_PAGES.length, "menu", ...TAB_CHOICES.filter(PAGE => !BUDGET_TABS.includes(PAGE)));
    onDOMReady(arrangeTabs);
  }
};
/* #endregion TABS */
