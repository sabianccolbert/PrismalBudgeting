// Testing, the frame around every page: the bar at the top, the dock at the bottom, going from page to page (an address
// after the #, so Back and Forward work), the changes counter, and this preview's own look, stars, and sounds. Loaded
// last: it starts everything.
"use strict";

// What each page's tab, button, and link needs. dock: it can be one of the dock's three; bare: a home screen icon's page
// or a public one, with no dock.
const PLACES = {
  home: { name: "Home", icon: "home" },
  kitchen: { name: "Kitchen", icon: "kitchen", dock: true },
  lists: { name: "Lists", icon: "lists", dock: true },
  bob: { name: "Bob", picture: "/Resources/Bob.webp", dock: true },
  menu: { name: "Menu", icon: "menu" },
  snapshot: { name: "Snapshot", icon: "snapshot" },
  recurring: { name: "Recurring", icon: "repeat", dock: true },
  equity: { name: "Equity", icon: "scale", dock: true },
  budgets: { name: "Budgets", icon: "folder", dock: true },
  paycheck: { name: "Paycheck", icon: "calc", dock: true },
  accrual: { name: "Accrual", icon: "graph", dock: true },
  logs: { name: "Logs", icon: "log", dock: true },
  business: { name: "Business", icon: "store", dock: true },
  taxes: { name: "Taxes", picture: "/Resources/Bob.webp", dock: true },
  settings: { name: "Settings", icon: "gear", dock: true }
};

const state = {
  page: "home",
  from: "home",                         // The page before this one, for Back
  tabs: ["kitchen", "lists", "bob"],    // The dock's three (Settings' Front Page Tabs)
  budget: "My Budget",
  theirs: 3,                            // Changes other devices made since the Change Logs were last looked at
  mine: [],                             // What this visit changed, for Undo (none of it is kept)
  undone: [],
  waiting: false,                       // Entries from another device's icons are waiting
  start: false,                         // Getting Started shows
  loading: false,                       // Home as it is while a slow connection loads it
  moreDays: [],                         // New Entry's More Start Days
  effects: false,
  music: false
};

/* ===============================
 *  THE FRAME
 * =============================== */
const pageIcon = (key, size = 21) => PLACES[key].picture ? `<img src="${PLACES[key].picture}" alt="" width="${size + 1}" height="${size + 1}">` : icon(PLACES[key].icon, size);

// The bar at the top: the budget, the month, what In Bank holds, and the tools
function drawTop() {
  const page = PAGES[state.page];
  const back = state.page === "home" || page.bare ? "" : iconBtn("left", "Back", "back");
  const title = page.top ? page.top() : `${back}<div class="topName"><h1 tabindex="-1">${page.title}</h1>${page.about ? `<p>${page.about}</p>` : ""}</div>${page.tools && !page.bare ? page.tools() : ""}`;
  const count = state.theirs + state.mine.length;
  const tools = page.bare ? page.tools?.() || "" : `
    ${iconBtn("search", "Search", state.page === "logs" ? "open|searchLogs" : "open|search")}
    <button type="button" class="counter ${count ? "some" : ""}" data-do="open|changes" aria-label="Changes: ${count}. Undo, Redo, and the Change Logs">${icon("undo", 18)}<b>${count}</b></button>
    <button type="button" class="iconBtn askBtn big" aria-label="Help" title="Help" data-do="open|help|${state.page}">?</button>`;
  $("#top").innerHTML = `<a class="logo" href="#/${page.bare ? "front" : "home"}" aria-label="Prismal Planning, ${page.bare ? "front page" : "Home"}"><img src="/Resources/Prismal.webp" alt="" width="40" height="40"></a>
    <div class="topLeft">${page.bare ? "" : `<button type="button" class="budgetBtn" data-do="open|budgets" translate="no"><span>${esc(state.budget)}</span>${icon("down", 14)}</button>`}<div class="topTitle">${title}</div></div>
    ${page.figures ? `<div class="figures">${page.figures()}</div>` : ""}
    <div class="topTools">${tools}<button type="button" class="testTag" data-do="open|about">Testing</button></div>`;
  document.body.classList.toggle("bare", !!page.bare);
  document.body.classList.toggle("onHome", state.page === "home");
}

// The dock: Home, the account's three pages, Snapshot, and the Menu, with New Entry in the middle
function drawDock() {
  if (PAGES[state.page].bare) return $("#dock").replaceChildren();
  const spot = (key) => `<a href="#/${key}" ${state.page === key ? `aria-current="page"` : ""}>${pageIcon(key)}<span>${PLACES[key].name}</span></a>`;
  const [first, second, third] = state.tabs;
  const kind = { lists: "List Item", kitchen: "Meal" }[state.page] || "Budget Entry";
  $("#dock").innerHTML = `<div class="dockIn">${spot("home")}${spot(first)}${spot(second)}<button type="button" class="newBtn" aria-label="New Entry" title="New Entry" data-do="open|newEntry|${kind}|${TODAY_AT}"><span>${icon("plus", 26)}</span></button>${spot(third)}${spot("snapshot")}${spot("menu")}</div>`;
}

const footer = () => `<footer class="footer"><p><span translate="no">Prismal Planning™</span> and its logo are trademarked</p><p><a href="mailto:admin@prismalplanning.org">admin@prismalplanning.org</a></p><p>${link("Privacy Policy &amp; Terms of Use", "privacy")} ${link("How Prismal Planning Works", "guide")}</p></footer>`;

// Draws the page the address names, and scrolls to its top, or stays where it was
function drawPage({ keepScroll = false, way = "" } = {}) {
  const page = PAGES[state.page];
  const holder = $("#page");
  const had = document.activeElement !== document.body;
  if (keepScroll) holder.style.minHeight = `${holder.offsetHeight}px`; // (So the page can't jump up while it's drawn again)
  holder.className = `page-${state.page}`;
  holder.innerHTML = page.draw() + footer();
  dress(holder);
  drawTop();
  drawDock();
  holder.style.minHeight = "";
  if (page.shown) page.shown();
  if (way && !lessMotion()) holder.animate([{ opacity: 0, transform: `translate${way === "up" ? "Y(28px)" : `X(${way === "left" ? "" : "-"}36px)`}` }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" });
  document.title = `Testing: ${page.title} - Prismal Planning`;
  if (had) keepFocus();
}
// Draws the page again where it is, with the keyboard's place on what it's told
function redraw(focus = "") {
  drawPage({ keepScroll: true });
  if (focus) $(focus)?.focus({ preventScroll: true });
}

/* ===============================
 *  GOING FROM PAGE TO PAGE
 * =============================== */
const scrolls = {}; // Where each page was scrolled to, for Back
const pageInAddress = () => { const name = location.hash.replace(/^#\/?/, "").split("/")[0]; return name === "" ? "home" : PAGES[name] ? name : "missing"; };
const spotInAddress = () => location.hash.split("/")[2] || "";
const order = ["quick-budget", "quick-calendar", "quick-lists", "front", "home", "kitchen", "lists", "bob", "snapshot", "menu"];
const sideOf = (page) => order.includes(page) ? order.indexOf(page) : order.length;

// Shows the page the address names, sliding from the side it's on (the Menu's pages are to the right of the rest)
function showPage(back = false) {
  const page = pageInAddress();
  const before = state.page;
  if (page !== before) {
    state.from = before;
    state.page = page;
    if (page === "logs") state.sawTheirs = true;
    else if (state.sawTheirs) { state.theirs = 0; state.sawTheirs = false; }
  }
  drawPage({ way: page === before ? "up" : sideOf(page) >= sideOf(before) ? "left" : "right" });
  window.scrollTo(0, back ? scrolls[page] || 0 : 0);
  const spot = spotInAddress();
  if (spot) goToPart(spot);
  else $("#page").focus({ preventScroll: true });
}
// To another page, closing any window first
function go(address) {
  closeAll(() => {
    scrolls[state.page] = window.scrollY;
    if (location.hash !== `#/${address}`) history.pushState({}, "", `#/${address}`);
    showPage();
  });
}
// A part of the page: opened if it's folded, and scrolled to
function goToPart(id) {
  const target = document.getElementById(id);
  if (!target) return;
  for (let fold = target.closest("details"); fold; fold = fold.parentElement.closest("details")) fold.open = true;
  target.scrollIntoView({ block: "start", behavior: lessMotion() ? "auto" : "smooth" });
  const heading = $("h2, summary", target) || target;
  if (!heading.hasAttribute("tabindex") && heading.tagName !== "SUMMARY") heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}
ACTIONS.go = (button, address) => go(address);
ACTIONS.jump = (button, id) => goToPart(id);
ACTIONS.back = () => go(state.from === state.page || PAGES[state.from]?.bare ? "home" : state.tabs.includes(state.page) || ["menu", "snapshot"].includes(state.page) ? "home" : "menu");

document.addEventListener("click", (event) => {
  const anchor = event.target.closest?.("a[href^='#']");
  if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
  event.preventDefault();
  if (anchor.classList.contains("skip")) return $("#page").focus();
  if (anchor.getAttribute("href").startsWith("#/")) return go(anchor.getAttribute("href").slice(2));
  goToPart(decodeURIComponent(anchor.getAttribute("href").slice(1)));
});
window.addEventListener("popstate", () => {
  const stay = history.state?.windows || 0;
  while (open.length > stay) dropWindow();
  const next = afterClosing;
  afterClosing = null;
  if (next) return next();
  if (pageInAddress() !== state.page) showPage(true);
});
window.addEventListener("hashchange", () => { if (!open.length && pageInAddress() !== state.page) showPage(true); });

/* ===============================
 *  CHANGES (counted and undone for this visit: nothing is saved)
 * =============================== */
function changed(words) {
  state.mine.push(words);
  state.undone = [];
  drawTop();
  say(`${words}. Preview only: nothing was saved.`, btn("Undo", "undo", "small"));
}
ACTIONS.changed = (button, words) => changed(words);
ACTIONS.undo = () => {
  const words = state.mine.pop();
  if (!words) return say("Nothing to undo");
  state.undone.push(words);
  afterUndo(`Undone: ${words}`);
};
ACTIONS.redo = () => {
  const words = state.undone.pop();
  if (!words) return say("Nothing to redo");
  state.mine.push(words);
  afterUndo(`Redone: ${words}`);
};
// After Undo or Redo: the counter drawn again, and the list of changes when it's open
function afterUndo(words) {
  drawTop();
  const box = open.length && open[open.length - 1].box;
  if (box && box.dataset.name === "changes") $(".windowBody", box).innerHTML = WINDOWS.changes().body;
  say(words);
}
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.target.closest?.("input, textarea, select") || open.length) return;
  const key = event.key.toLowerCase();
  if (key === "z" && !event.shiftKey) { event.preventDefault(); ACTIONS.undo(); }
  else if (key === "y" || (key === "z" && event.shiftKey)) { event.preventDefault(); ACTIONS.redo(); }
});

/* ===============================
 *  THE LOOK: a theme for this visit, still stars, and sounds
 * =============================== */
function useTheme(name) {
  if (name === "prismal") delete document.documentElement.dataset.look;
  else document.documentElement.dataset.look = name;
  drawStars();
}
const STARS = [];
let starTimer = 0;
let starCount = 70;
let starSpeed = 3; // (Not Found's sliders change these)
// Draws the stars where they are now, making any that are missing
function drawStars() {
  const canvas = $("#stars");
  const pen = canvas.getContext("2d");
  if (canvas.width !== innerWidth || canvas.height !== innerHeight) {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
  }
  if (!STARS.length) for (let i = 0; i < starCount; i += 1) STARS.push({ x: Math.random(), y: Math.random(), size: 0.6 + Math.random() * 1.3, dx: (Math.random() - 0.5) / 9000, dy: (Math.random() - 0.5) / 9000 });
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = pen.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--stars");
  const shown = Math.ceil(STARS.length * Math.min(1, 0.2 + innerWidth * innerHeight / 1600000)); // (Fewer on a small screen, where they'd crowd the words)
  const spots = STARS.slice(0, shown).map((star) => ({ x: star.x * canvas.width, y: star.y * canvas.height, size: star.size }));
  for (const [i, spot] of spots.entries()) {
    pen.globalAlpha = 0.5;
    pen.beginPath();
    pen.arc(spot.x, spot.y, spot.size, 0, 7);
    pen.fill();
    for (const other of spots.slice(i + 1)) {
      const far = Math.hypot(spot.x - other.x, spot.y - other.y);
      if (far > 120) continue;
      pen.globalAlpha = (1 - far / 120) * 0.14;
      pen.beginPath();
      pen.moveTo(spot.x, spot.y);
      pen.lineTo(other.x, other.y);
      pen.stroke();
    }
  }
}
// One frame of the stars drifting
function moveStars() {
  cancelAnimationFrame(starTimer);
  drawStars();
  if (lessMotion() || document.documentElement.classList.contains("holdStars")) return;
  let last = 0;
  const step = (time) => {
    starTimer = requestAnimationFrame(step);
    if (time - last < 50 || document.hidden) return; // (20 times a second is plenty for a slow drift)
    last = time;
    for (const star of STARS) {
      star.x = (star.x + star.dx * starSpeed + 1) % 1;
      star.y = (star.y + star.dy * starSpeed + 1) % 1;
    }
    drawStars();
  };
  starTimer = requestAnimationFrame(step);
}
window.addEventListener("resize", drawStars);

// Sounds are off until Settings turns them on here: the site's own twinkles for what's tapped, and its quiet music
const play = (name, volume) => { const sound = new Audio(`/Resources/Sounds/${name}.mp3`); sound.volume = volume; sound.play().catch(() => {}); };
let musicTimer = 0;
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("button, a");
  if (!state.effects || !button) return;
  if (button.matches(".main, [aria-checked=true]")) play("Ding", 0.35);
  else if (button.matches(".no, [data-do=close], [aria-checked=false][role=switch]")) play("Shatter", 0.25);
  else play(`Twinkle${1 + Math.floor(Math.random() * 3)}`, 0.25);
});
// A quiet note now and then, for as long as the music's on
function music() {
  clearTimeout(musicTimer);
  if (!state.music) return;
  play(`Ambient${1 + Math.floor(Math.random() * 5)}`, 0.12);
  musicTimer = setTimeout(music, 1400 + Math.random() * 1800); // (Far-off twinkles, one after another)
}
ACTIONS.sounds = (button, which) => {
  state[which] = button.getAttribute("aria-checked") === "true";
  if (which === "music") music();
};

document.documentElement.classList.remove("noJs");
history.replaceState({}, "", location.hash || "#/home");
state.page = pageInAddress();
drawPage();
if (spotInAddress()) goToPart(spotInAddress());
moveStars();
