// Show Me: a small card that walks someone through a part of the site, after Bob told them about it (Ask Bob.js showMe). Each
// step brings its part into view with Show.js, opening what it's inside of first, with a ring around it. The person does
// the rest: nothing here types, saves, or changes anything.
// What to show is kept in this tab while it's going (KEY): { page, kind, id, step }, by Reference.js's names. kind is "how"
// (a how-to's steps), "tour" (a page's parts, one by one), or "part" (just one). Layout.js brings this file in on a page that
// opens while there's one, and it's over as soon as the person goes anywhere else.
//   begin()   goes on from what's kept: Ask Bob.js calls it for his own page
// It imports what it needs by its fingerprinted address (assetUrl).

const KEY = "prismal_bob_show";
const RING_MS = 7000; // How long the ring stays (longer than anyone needs to find it)
const SLIDES_MS = 1500; // How long a part can take to come to rest
const WINDOWS = ".budgetPanel, #searchBox, .helpView, .is-editing";
const NAMES = { guide: "how" }; // The pages this file's map calls something else

const kept = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { return null; } };
const keep = (now) => { try { if (now) sessionStorage.setItem(KEY, JSON.stringify(now)); else sessionStorage.removeItem(KEY); } catch {} };
const el = (tag, className = "", text = "") => { const made = document.createElement(tag); if (className) made.className = className; if (text) made.textContent = text; return made; };

let now = null; // { page, kind, id, step }
let steps = []; // [{ says, part, heading }]
let card = null, ring = null, show = null;
let typed = false; // The person typed in a window: it isn't closed for a step outside of it
let turn = 0; // (A step that's still being found when another is asked for is let go)

const style = window.STYLE;
const told = (one) => one[style]?.says || (typeof one[style] === "string" ? one[style] : "") || one.says || "";

// The steps of what's kept: a how-to's, a page's tour, or one part
function stepsOf(home, { kind, id }) {
  const part = (name) => home.parts.find(one => one.id === name) || null;
  if (kind === "how") {
    const how = home.howTos.find(one => one.id === id);
    return (how?.steps || []).map(step => ({ says: told(step), part: part(step.part), heading: how.name }));
  }
  const parts = kind === "tour" ? home.tour.map(part).filter(one => one && one[style] !== null) : [part(id)].filter(Boolean);
  return parts.map(one => ({ says: told(one), part: one, heading: one.name }));
}

export async function begin() {
  now = kept();
  if (!now) return;
  if ((NAMES[window.PAGE] || window.PAGE) !== now.page) return keep(null);
  let site;
  [{ SITE: site }, show] = await Promise.all(["Reference", "Show"].map(name => import(window.assetUrl(`/Javascript/Bob/${name}.js`))));
  const home = site.find(one => one.page === now.page);
  steps = home ? stepsOf(home, now) : [];
  if (!steps.length) return end();
  typed = false;
  makeCard();
  go(Math.min(now.step || 0, steps.length - 1));
}

function button(text, press, className = "") {
  const made = el("button", `budgetButton ${className}`.trim(), text);
  made.type = "button";
  made.addEventListener("click", press);
  return made;
}

function makeCard() {
  card?.remove();
  card = el("section", "bobSteps");
  card.setAttribute("aria-label", "Bob's steps");
  const close = button("\u00D7", end, "bobStepsClose"), words = el("div", "bobStepsWords"), row = el("div", "bobStepsRow");
  close.setAttribute("aria-label", "Close Bob's steps");
  words.setAttribute("aria-live", "polite");
  words.append(el("p", "bobStepsCount"), el("p", "bobStepsSays"), el("p", "bobStepsNote"));
  row.append(button("Back", () => go(now.step - 1)), button("Back To Bob", toBob), button("Next", () => (now.step < steps.length - 1 ? go(now.step + 1) : end()), "primary"));
  card.append(close, words, row);
  // (A tap on it isn't one outside of a window, which would close the window)
  for (const kind of ["pointerdown", "mousedown", "click", "keydown"]) card.addEventListener(kind, (event) => event.stopPropagation());
  document.body.append(card);
  document.addEventListener("input", noteTyping, true);
  document.addEventListener("click", tapped, true);
}
const noteTyping = (event) => { if (event.isTrusted && event.target.closest?.(WINDOWS)) typed = true; };
// The step's own button was tapped: on to the next one, once what it opens is there
function tapped(event) {
  const at = placeAt(), one = at && event.isTrusted && show.find(at);
  if (one?.localName === "button" && one.contains(event.target) && now.kind === "how" && now.step < steps.length - 1) setTimeout(() => { if (card) go(now.step + 1); }, 350);
}
const placeAt = () => { const { part } = steps[now.step] || {}; return part ? show.placeOf(part, style)?.at : null; };

async function go(to) {
  if (to < 0) return;
  const mine = ++turn, { says, part, heading } = steps[to], place = part && show.placeOf(part, style);
  now.step = to;
  // (A part that's on another page: its step goes on there)
  if (place?.page && place.page !== now.page) {
    keep({ ...now, page: place.page });
    return window.transitionTo(PAGE_INFO[place.page].href);
  }
  keep(now);
  const [count, words, note] = card.querySelectorAll("p"), [back, , next] = card.querySelectorAll(".bobStepsRow button");
  count.textContent = steps.length > 1 ? `${heading} (${to + 1} of ${steps.length})` : heading;
  words.textContent = says;
  note.textContent = "";
  back.hidden = to === 0;
  next.textContent = to === steps.length - 1 ? "Done" : "Next";
  dropRing();
  settle(null);
  if (!place) return;
  // (What the person typed is in a window that this part isn't in: only the words, then)
  const open = [...document.querySelectorAll(WINDOWS)].some(one => one.getClientRects().length);
  const covered = typed && open && !show.find(place.at)?.closest(WINDOWS);
  const found = covered ? null : await show.reveal(part, style, { smooth: !window.lessMotion?.() });
  if (mine !== turn || !card) return;
  if (!found) {
    note.textContent = covered ? "It's behind the window that's open." : "I couldn't find that on this page right now.";
  } else {
    settle(found);
    putRing(place.at);
  }
  next.focus({ preventScroll: true });
}

// Where the card goes: over the page's bottom, or at its top when it would cover the part (one that's taller than the
// screen starts at the screen's top, where what matters in it is)
function settle(found) {
  const page = getComputedStyle(document.documentElement), under = parseFloat(page.scrollPaddingBottom) || 14;
  card.style.setProperty("--STEPS_UNDER", `${under}px`);
  card.classList.remove("isOver");
  if (!found || found.offsetHeight > innerHeight * 0.6) return;
  const { top, bottom } = found.getBoundingClientRect(), { height } = card.getBoundingClientRect();
  const low = Math.max(0, bottom - (innerHeight - under - height)), high = Math.max(0, 14 + height - top);
  card.classList.toggle("isOver", low > 0 && high < low);
}

// The ring: over the part, wherever it goes, for a while
function putRing(at) {
  dropRing();
  const mine = ring = el("div", "bobRing"), from = performance.now();
  let was = "";
  ring.setAttribute("aria-hidden", "true");
  document.body.append(ring);
  (function follow() {
    if (ring !== mine) return;
    const one = show.find(at), been = performance.now() - from;
    if (!one || been > RING_MS) return dropRing();
    const { left, top, width, height } = one.getBoundingClientRect(), now = `${left} ${top}`;
    // (A window can still be sliding in on a slow phone: the card goes by where the part comes to rest)
    if (now !== was && been < SLIDES_MS) settle(one);
    was = now;
    Object.assign(mine.style, { transform: `translate(${left - 5}px, ${top - 5}px)`, width: `${width + 10}px`, height: `${height + 10}px` });
    requestAnimationFrame(follow);
  })();
}
function dropRing() {
  ring?.remove();
  ring = null;
}

function end() {
  turn++;
  keep(null);
  dropRing();
  card?.remove();
  card = null;
  document.removeEventListener("input", noteTyping, true);
  document.removeEventListener("click", tapped, true);
}
function toBob() {
  end();
  const box = document.getElementById("askBob");
  if (box) return show.leave().then(() => { box.scrollIntoView({ block: "start", behavior: window.lessMotion?.() ? "instant" : "smooth" }); box.querySelector("#askTalk").focus({ preventScroll: true }); });
  window.transitionTo(PAGE_INFO.bob.href);
}
