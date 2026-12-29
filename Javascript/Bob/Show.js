// Finds a part of this page that Ask Bob's reference names (Reference.js), and brings it into view, opening what it's inside
// of first. It only taps what the part says opens it (a window, a day, a folded card), and only while the part isn't
// showing, and it closes only the windows it opened, so it never saves or changes anything, or shuts what a person was
// typing in (bob-reference.mjs plays every part, and says if one did). It imports nothing.

const showing = (el) => {
  if (!el.isConnected || el.closest("[hidden], [inert]") || (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true }))) return false;
  const { width, height } = el.getBoundingClientRect();
  return width > 1 && height > 1;
};
const plain = (text) => (text || "").replace(/\s+/g, " ").trim().toLowerCase();
const pause = (ms) => new Promise(done => setTimeout(done, ms));
// What look() finds, as soon as it finds something (null: nothing, by the time the wait is over)
async function until(look, wait) {
  for (const end = performance.now() + wait; performance.now() < end; await pause(60)) {
    const found = look();
    if (found) return found;
  }
  return null;
}

// What's showing at a place: a selector, or [selector, words] for the one whose words or label start with those (null: none)
export function find(at) {
  const [css, words] = Array.isArray(at) ? at : [at, ""];
  return [...document.querySelectorAll(css)].find(el => showing(el) && (!words || [el.textContent, el.getAttribute("aria-label")].some(text => plain(text).startsWith(plain(words))))) || null;
}

// Where a part is in this style: { at, open, page }, or null when the style doesn't have it, or it's only told in words
// (page: one it's on instead)
export function placeOf(part, style) {
  if (part?.[style] === null) return null;
  const { at = part?.at, open = part?.open || [], page = part?.page } = part?.[style] || {};
  return at ? { at, open, page } : null;
}

// The windows a part can be in, each with what closes it
const WINDOWS = [[".budgetPanel", ".budgetPanel .panelCorner .panelClose"], ["#searchBox", "#searchClose"], [".helpView", ".helpView .helpClose"], [".is-editing", ".is-editing .cellClose"]];
const openNow = () => WINDOWS.filter(([box, close]) => find(box) && find(close));
let mine = []; // The ones reveal() opened that are still open

// Closes them, the last one first
export async function leave(wait = 3000) {
  for (const [box, close] of mine.splice(0).reverse()) {
    find(close)?.click();
    await until(() => !find(box), wait);
  }
}

// Whether something it's in is still sliding or growing into place. (A slow phone can hold the first moment of that for a
// while, so where it is says nothing yet)
function arriving(el) {
  for (let one = el; one; one = one.parentElement) if (one.getAnimations?.().some(move => move.playState === "running" && move.effect?.getComputedTiming().endTime < 2000)) return true;
  return false;
}

// Whether it has stopped moving (a window slides in, and a page scrolls)
async function still(at, wait) {
  const from = performance.now();
  let was = "", same = 0;
  return until(() => {
    const el = find(at), { left = 0, top = 0, height = 0 } = el?.getBoundingClientRect() || {}, now = `${Math.round(left)} ${Math.round(top)} ${Math.round(height)}`;
    same = el && now === was ? same + 1 : 0;
    was = now;
    return same > 2 && (!arriving(el) || performance.now() - from > 2000) && el;
  }, wait);
}

const onScreen = (el) => { const { top, height } = el.getBoundingClientRect(), middle = top + Math.min(height, innerHeight) / 2; return middle > 0 && middle < innerHeight; };

// The part itself, on the screen (null: it isn't on this page, or nothing opened it in time)
export async function reveal(part, style, { wait = 5000, smooth = false } = {}) {
  const place = placeOf(part, style);
  if (!place) return null;
  mine = mine.filter(([box]) => find(box));
  // (What an earlier part opened would be over this one)
  if (mine.length && !mine.some(([box]) => find(place.at)?.closest(box))) await leave();
  const before = openNow().map(([box]) => box);
  // (From the furthest along that's showing: the ones before it are done already, and another tap could undo them. A fold
  // that's open stays open: a tab keeps the ones a person opened)
  for (let next = 0; next < place.open.length && !find(place.at);) {
    const step = await until(() => find(place.at) ? "there" : place.open.map((opener, at) => at >= next && find(opener) ? at + 1 : 0).reduce((most, at) => Math.max(most, at), 0), wait);
    if (!step || step === "there") break;
    const opener = find(place.open[step - 1]);
    if (opener?.getAttribute("aria-expanded") !== "true") opener?.click();
    next = step;
  }
  let el = await still(place.at, wait);
  mine.push(...openNow().filter(([box]) => !before.includes(box) && !mine.some(([one]) => one === box)));
  if (!el) return null;
  // (One taller than the screen starts at its top. And once more, when the page moved under it as it scrolled)
  for (let tries = 0; el && tries < 2 && (!tries || !onScreen(el)); tries++) {
    el.scrollIntoView({ block: el.getBoundingClientRect().height > innerHeight * 0.8 ? "start" : "center", inline: "nearest", behavior: smooth && !tries ? "smooth" : "instant" });
    el = await still(place.at, wait);
  }
  return el;
}
