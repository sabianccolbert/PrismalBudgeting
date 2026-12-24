// Testing, the parts: what every page of the preview is built from (icons, an entry's marks, fields, windows, notes,
// the date and time pickers, line graphs). The preview shows the site's new look with made-up examples written into
// sample.js. It loads none of the site's own scripts, keeps nothing, and sends nothing, so no real budget is touched.
//
// Pages are written as text (esc() around anything typed), and one listener does every button: data-do="name|a|b" runs
// ACTIONS.name(button, a, b). The site's security policy refuses style attributes, so a part that needs a style of its
// own says it in data-css, and dress() puts it on.
"use strict";

const ACTIONS = {};  // Every button's action, by name
const WINDOWS = {};  // Every window, by name: (argument) => { title, body, ... } for openWindow
const PAGES = {};    // Every page, by its address: { title, draw, ... } (app.js shows them)

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lessMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("still");
let nextId = 0;
const newId = (name) => `${name}${nextId += 1}`;

/* ===============================
 *  DAYS (the examples are placed around today, so the preview always looks current)
 * =============================== */
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const TODAY = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const two = (n) => String(n).padStart(2, "0");
const dateText = (date) => `${two(date.getMonth() + 1)}/${two(date.getDate())}/${date.getFullYear()}`;
const shortDate = (date) => `${two(date.getMonth() + 1)}/${two(date.getDate())}`;
const longDate = (date) => `${DAY_NAMES[date.getDay()]}, ${MONTH_NAMES[date.getMonth()]} ${date.getDate()}`;
const day = (days) => dateText(addDays(TODAY, days)); // A date so many days from today, as the site writes one
const mmdd = (days) => shortDate(addDays(TODAY, days));
const money = (amount) => `${amount < 0 ? "-" : ""}$${Math.abs(amount).toFixed(2)}`;
const whole = (amount) => `${amount < 0 ? "-" : ""}$${Math.floor(Math.abs(amount))}`; // (A phone's days leave off the cents)

// A typed date, or null when it isn't one
function readDate(text) {
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(text).trim());
  if (!parts) return null;
  const date = new Date(+parts[3], +parts[1] - 1, +parts[2]);
  return date.getMonth() === +parts[1] - 1 ? date : null;
}

/* ===============================
 *  ICONS AND MARKS
 * =============================== */
const ICONS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  snapshot: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  kitchen: "M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM2.5 13H5M19 13h2.5M9 8c-1-1.5 1-2.5 0-4M14 8c-1-1.5 1-2.5 0-4",
  lists: "M10 6h10M10 12h10M10 18h10M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17",
  menu: "M4 7h16M4 12h16M4 17h16",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  left: "M14.5 6l-6 6 6 6",
  right: "M9.5 6l6 6-6 6",
  down: "M6 9.5l6 6 6-6",
  up: "M6 14.5l6-6 6 6",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  undo: "M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3",
  redo: "M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3",
  search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM16 16l4.5 4.5",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3.5V7M16 3.5V7",
  clock: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 7.5V12l3 2",
  bolt: "M13 3L5 13.5h6L10 21l8.5-11H12z",
  bell: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4",
  share: "M12 15V4M8 7.5L12 3.5l4 4M6 11.5H5v9h14v-9h-1",
  gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800",
  logout: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  drag: "M5 9h14M5 15h14",
  trash: "M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13",
  pencil: "M5 19l1-4L16.5 4.5l3 3L9 18z",
  copy: "M8.5 8.5H20V20H8.5zM15.5 8.5V4H4v11.5h4.5",
  user: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.500-4 3.5-6 7-6s6.5 2 7 6",
  sheet: "M4 4h16v16H4zM4 9.5h16M4 14.5h16M10 4v16",
  repeat: "M5 11V9.5A3.5 3.5 0 0 1 8.5 6H19M16 3l3 3-3 3M19 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5M8 21l-3-3 3-3",
  scale: "M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z",
  calc: "M5 3.5h14v17H5zM8 7h8M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01",
  graph: "M4 4v16h16M7 15l4-5 3 3 5-7",
  log: "M6 3.5h9l4 4v13H6zM9 11h7M9 15h7M14.5 3.5V8H19",
  store: "M4 10v10h16V10M3 10l2-6h14l2 6zM9.5 20v-6h5v6",
  folder: "M3.5 6h6l2 2.5h9V19h-17z",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  pin: "M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0c0 5 6.5 11 6.5 11zM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  note: "M5 4h14v10l-5 6H5zM14 20v-6h5",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"
};
const icon = (name, size = 22) => `<svg class="icon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="${ICONS[name]}"/></svg>`;

// An entry's mark says its refraction type by its shape, and which way its money goes by its color and where it points
// (red and down for a cost, green and up for a gain): a triangle is Regular, an arrowhead Hidden, and two bars a Transfer,
// their short bar at the end they point to. The day's totals are the same shapes, empty. The marks for a type by itself
// go both ways.
const DOWN = "M1.5 2.5h11L7 12.5z";
const UP = "M1.5 11.5h11L7 1.5z";
const OUT = "M1.5 2.800h11v2.800h-11zM3.200 8.400h7.600v2.800H3.200z";
const IN = "M3.200 2.800h7.600v2.800H3.200zM1.5 8.400h11v2.800h-11z";
const BOWL = "M1 6h12a6 6 0 0 1-12 0z";
const MARKS = {
  cost: `<path class="shape" d="${DOWN}"/>`,
  gain: `<path class="shape" d="${UP}"/>`,
  transferOut: `<path class="shape" d="${OUT}"/>`,
  transferIn: `<path class="shape" d="${IN}"/>`,
  hiddenDown: `<path class="arrow" d="M2 4.500l5 5 5-5"/>`,
  hiddenUp: `<path class="arrow" d="M2 9.500l5-5 5 5"/>`,
  regular: `<path class="shape" d="M2.500 5.800L7 1l4.500 4.800zM2.500 8.200h9L7 13z"/>`,
  transfer: `<path class="shape" d="M1.5 3h11v2.600h-11zM1.5 8.400h11V11h-11z"/>`,
  hidden: `<path class="line" d="M3 5.500l4-4 4 4M3 8.500l4 4 4-4"/>`,
  costs: `<path class="open" d="${DOWN}"/>`,
  gains: `<path class="open" d="${UP}"/>`,
  transfersOut: `<path class="open" d="${OUT}"/>`,
  transfersIn: `<path class="open" d="${IN}"/>`,
  bank: `<path class="line" d="M1 5.5c2-2.5 4-2.5 6 0s4 2.5 6 0M1 10c2-2.5 4-2.5 6 0s4 2.5 6 0"/>`,
  meal: `<path class="shape" d="${BOWL}"/>`,
  short: `<path class="open" d="${BOWL}"/><path class="line" d="M7 1v2.5"/>`,
  event: `<path class="shape" d="M1 4.5h12v5H1z"/>`,
  low: `<path class="open" d="M2.5 3.5h9V12a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1z"/><path class="shape" d="M4.5 10h5v1.300h-5z"/><path class="line" d="M4.5 1.200h5"/>`,
  bell: `<path class="shape" d="M2.5 10V6.200a4.5 4.5 0 0 1 9 0V10l1 1.200h-11zM5.5 12h3v1.200h-3z"/>`,
  seen: `<path class="open" d="M3 10V6.200a4 4 0 0 1 8 0V10l1 1.200H2zM5.5 12.5h3"/>`,
  asset: `<path class="shape" d="M1.5 1.5h6l5 5.5-5.5 5.5-5.5-5.5z"/><path class="cut" d="M4.5 4.5h.01"/>`,
  putin: `<path class="line" d="M7 1.5v6.5M4 5.5L7 8.5l3-3M2 12.5h10"/>`,
  tookout: `<path class="line" d="M7 9V2M4 4.5l3-3 3 3M2 12.5h10"/>`
};
const mark = (kind, size = 14) => `<svg class="mark mark-${kind}" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 14 14">${MARKS[kind]}</svg>`;

/* ===============================
 *  SMALL PARTS
 * =============================== */
// Puts on each part's own styles (data-css: "width: 40%; --c: #fff"), which the page's security policy allows from here
function dress(root) {
  for (const part of $$("[data-css]", root)) {
    for (const rule of part.dataset.css.split(";")) {
      const at = rule.indexOf(":");
      if (at > 0) part.style.setProperty(rule.slice(0, at).trim(), rule.slice(at + 1).trim());
    }
  }
  if (root.matches?.("form, .form")) showWhen(root);
  $$("form, .form", root).forEach(showWhen);
  $$("[data-graph]", root).forEach((figure) => graphSizes.observe(figure));
}

// A button: words, what it does, and its kind ("main" is the recommended one, "no" the one to be careful with)
const btn = (words, action, kind = "", more = "") => `<button type="button" class="btn ${kind}" data-do="${esc(action)}" ${more}>${words}</button>`;
const iconBtn = (name, label, action, more = "") => `<button type="button" class="iconBtn" aria-label="${esc(label)}" title="${esc(label)}" data-do="${esc(action)}" ${more}>${icon(name)}</button>`;
const ask = (topic) => `<button type="button" class="askBtn" aria-label="What is this?" aria-expanded="false" data-do="explain">?</button><span class="explain" hidden>${topic}</span>`;
const link = (words, page, kind = "") => `<a class="${kind}" href="#/${page}">${words}</a>`;
const buttons = (...all) => `<div class="buttons">${all.join("")}</div>`;
const hint = (words) => `<p class="hint">${words}</p>`;

// A field and its label. For a group of controls, group() names them together.
function field(label, control, note = "") {
  return `<label class="field"><span class="label">${label}</span>${control}${note ? `<span class="hint">${note}</span>` : ""}</label>`;
}
// A labeled group of controls, for what a single label can't name
function group(label, controls, note = "") {
  const id = newId("group");
  return `<div class="field" role="group" aria-labelledby="${id}"><span class="label" id="${id}">${label}</span>${controls}${note ? `<span class="hint">${note}</span>` : ""}</div>`;
}
const box = (value = "", placeholder = "", more = "") => `<input class="box" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" ${more}>`;
const moneyBox = (value = "", label = "Amount") => box(value, "0.00", `inputmode="numeric" data-money aria-label="${esc(label)}"`);
const area = (value = "", placeholder = "") => `<textarea class="box" rows="4" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`;
const list = (options, picked = options[0], label = "", name = "") => `<select class="box" ${label ? `aria-label="${esc(label)}"` : ""} ${name ? `data-name="${name}"` : ""}>${options.map((option) => `<option ${option === picked ? "selected" : ""}>${esc(option)}</option>`).join("")}</select>`;

// A date box with its calendar button, and a time box (tapping it opens the time picker)
const dateBox = (value = "", label = "Date", after = "") => `<span class="withButton"><input class="box" type="text" value="${value}" placeholder="MM/DD/YYYY" inputmode="numeric" aria-label="${esc(label)}" data-date autocomplete="off">${iconBtn("calendar", `Pick ${label.toLowerCase()}`, "pickDate")}${after}</span>`;
const timeBox = (value, label = "Time") => `<button type="button" class="box timeBox" data-do="pickTime" aria-label="${esc(label)}, ${value || "none"}" data-label="${esc(label)}">${value || "Any time"}</button>`;

// One choice out of a few. In a form, data-when="type=Hidden,Transfer" on another part shows it only for those choices.
function choice(name, options, picked = options[0], label = name) {
  const buttonsText = options.map((option) => {
    const [value, words = value] = Array.isArray(option) ? option : [option];
    return `<button type="button" class="pick" role="radio" aria-checked="${value === picked}" tabindex="${value === picked ? 0 : -1}" data-value="${esc(value)}" data-do="choose">${words}</button>`;
  }).join("");
  return `<div class="choice" role="radiogroup" aria-label="${esc(label)}" data-name="${esc(name)}">${buttonsText}</div>`;
}
const toggle = (words, on = false, note = "", name = "", action = "") => `<div class="toggleRow"><button type="button" class="toggle" role="switch" aria-checked="${on}" ${name ? `data-name="${name}"` : ""} data-do="flip${action ? `|${esc(action)}` : ""}"><span class="knob" aria-hidden="true"></span><span class="toggleWords">${words}</span></button>${note ? `<span class="hint">${note}</span>` : ""}</div>`;
const tick = (words, on = true, action = "", more = "") => `<button type="button" class="tick" role="checkbox" aria-checked="${on}" data-do="flip${action ? `|${esc(action)}` : ""}" ${more}><span class="tickBox" aria-hidden="true">${icon("check", 16)}</span><span>${words}</span></button>`;

// A line in a list: a mark or an icon, its name, a few words, and what's at its right
function row({ lead = "", name, about = "", right = "", action = "", tone = "", side = "", more = "" }) {
  const inside = `${lead ? `<span class="rowLead">${lead}</span>` : ""}<span class="rowWords"><span class="rowName">${name}</span>${about ? `<span class="rowAbout">${about}</span>` : ""}</span>${right ? `<span class="rowRight ${tone}">${right}</span>` : ""}`;
  const main = action ? `<button type="button" class="rowMain" data-do="${esc(action)}" ${more}>${inside}${action.startsWith("open|") || action.startsWith("go|") ? icon("right", 16) : ""}</button>` : `<div class="rowMain">${inside}</div>`;
  return `<li class="row">${main}${side ? `<span class="rowSide">${side}</span>` : ""}</li>`;
}
const rows = (...all) => `<ul class="rows">${all.flat().join("")}</ul>`;
const toneOf = (amount) => amount < 0 ? "tone-cost" : amount > 0 ? "tone-gain" : "";

// A part of a page: open, or one that folds by its title
function part(title, body, { fold = null, about = "", tools = "", id = "", wide = false } = {}) {
  const key = id || title.toLowerCase().replace(/[^a-z]+/g, "-");
  const head = `<h2>${title}</h2>`;
  if (fold === null) return `<section class="part ${wide ? "wide" : ""}" id="${key}" data-card="${esc(title)}"><div class="partHead">${head}${tools}</div>${about ? hint(about) : ""}${body}</section>`;
  return `<details class="part ${wide ? "wide" : ""}" id="${key}" data-card="${esc(title)}" ${fold ? "open" : ""}><summary class="partHead">${head}${icon("down", 18)}</summary>${tools ? `<div class="partTools">${tools}</div>` : ""}${about ? hint(about) : ""}${body}</details>`;
}
const stat = (label, value, note = "", tone = "") => `<div class="stat"><span class="statLabel">${label}</span><span class="statValue ${tone}">${value}</span>${note ? `<span class="hint">${note}</span>` : ""}</div>`;
const stats = (...all) => `<div class="stats">${all.join("")}</div>`;
const bar = (percent, label, state = "") => `<span class="bar ${state}" role="img" aria-label="${esc(label)}"><span data-css="width: ${Math.min(percent, 100)}%"></span></span>`;
const table = (heads, lines) => `<div class="tableBox" tabindex="0" role="region" aria-label="${esc(heads[0])} table"><table><thead><tr>${heads.map((head) => `<th scope="col">${head}</th>`).join("")}</tr></thead><tbody>${lines.map((line) => `<tr>${line.map((cell, i) => i ? `<td>${cell}</td>` : `<th scope="row">${cell}</th>`).join("")}</tr>`).join("")}</tbody></table></div>`;

/* ===============================
 *  WHAT THE SMALL PARTS DO
 * =============================== */
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-do]");
  if (!button || button.disabled || button.getAttribute("aria-disabled") === "true") return;
  const [name, ...words] = button.dataset.do.split("|");
  if (!button.contains(document.activeElement)) button.focus({ preventScroll: true }); // (Safari doesn't focus what's clicked)
  if (ACTIONS[name]) ACTIONS[name](button, ...words);
  keepFocus();
});
// When what had the keyboard's place is gone, it goes to the title of the window on top, or the page
function keepFocus() {
  if (document.activeElement !== document.body) return;
  (open.length ? $("h2", open[open.length - 1].box) : $("#page")).focus({ preventScroll: true });
}

// The parts a form shows only for some choices (data-when="name=one,two", or "name=on" for a switch)
function showWhen(form) {
  for (const piece of $$("[data-when]", form)) {
    const [name, values] = piece.dataset.when.split("=");
    const from = $(`[data-name="${name}"]`, form);
    if (!from) continue;
    const now = from.tagName === "SELECT" ? from.value : from.getAttribute("role") === "switch" ? (from.getAttribute("aria-checked") === "true" ? "on" : "off") : $("[aria-checked=true]", from)?.dataset.value;
    piece.hidden = !values.split(",").includes(now);
  }
}
const formOf = (part) => part.closest("form, .form");

ACTIONS.choose = (button) => {
  for (const other of $$("[role=radio]", button.parentElement)) {
    other.setAttribute("aria-checked", String(other === button));
    other.tabIndex = other === button ? 0 : -1;
  }
  if (formOf(button)) showWhen(formOf(button));
  button.parentElement.dispatchEvent(new CustomEvent("chosen", { bubbles: true, detail: button.dataset.value }));
};
// A switch or a checkbox, and then what else it does ("flip|say|Words", or an action of its own)
ACTIONS.flip = (button, action, ...words) => {
  button.setAttribute("aria-checked", String(button.getAttribute("aria-checked") !== "true"));
  if (formOf(button)) showWhen(formOf(button));
  if (action) ACTIONS[action]?.(button, ...words);
};
ACTIONS.explain = (button) => {
  const words = button.nextElementSibling;
  words.hidden = !words.hidden;
  button.setAttribute("aria-expanded", String(!words.hidden));
};
document.addEventListener("change", (event) => {
  if (event.target.matches?.("select[data-name]") && formOf(event.target)) showWhen(formOf(event.target));
});

// The arrow keys go through a choice's buttons, and an amount fills in from its cents
document.addEventListener("keydown", (event) => {
  const radio = event.target.closest?.("[role=radio]");
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!radio || !step) return;
  event.preventDefault();
  const all = $$("[role=radio]", radio.parentElement);
  const next = all[(all.indexOf(radio) + step + all.length) % all.length];
  next.focus();
  next.click();
});
document.addEventListener("input", (event) => {
  if (!event.target.matches?.("[data-money]")) return;
  const digits = event.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
  event.target.value = digits ? `${digits.padStart(3, "0").slice(0, -2)}.${digits.padStart(3, "0").slice(-2)}` : "";
});

// A note at the bottom of the screen for a few seconds (over any window: it opens in the browser's top layer)
function say(words, action = "") {
  const holder = $("#notes");
  const note = document.createElement("p");
  note.className = "note";
  note.innerHTML = `<span>${esc(words)}</span>${action}`;
  holder.append(note);
  while (holder.children.length > 3) holder.firstElementChild.remove();
  if (holder.showPopover) {
    if (holder.matches(":popover-open")) holder.hidePopover();
    holder.showPopover();
  }
  setTimeout(() => {
    note.remove();
    if (!holder.children.length && holder.showPopover && holder.matches(":popover-open")) holder.hidePopover();
  }, 5000); // (How long a note stays to be read)
}
ACTIONS.say = (button, ...words) => say(words.join("|"));

/* ===============================
 *  WINDOWS (real dialogs, so the focus, Escape, and what's behind them are the browser's own work)
 * =============================== */
const open = [];        // The windows open now, the newest last: { box, origin }
let afterClosing = null; // What to do once the browser has stepped back out of them

// Each window is a step in the browser's history, so a phone's back gesture closes the one on top
// (shut: what it does however it's closed)
function openWindow({ title, body, wide = false, tools = "", name = "", shut = null }) {
  const box = document.createElement("dialog");
  const id = newId("window");
  box.className = `window ${wide ? "wide" : ""}`;
  box.dataset.name = name;
  box.setAttribute("aria-labelledby", id);
  box.innerHTML = `<div class="windowHead"><h2 id="${id}" tabindex="-1">${title}</h2>${tools}${iconBtn("close", "Close", "close")}</div><div class="windowBody form">${body}</div>`;
  document.body.append(box);
  dress(box);
  box.addEventListener("cancel", (event) => { event.preventDefault(); closeWindow(); });
  box.addEventListener("pointerdown", (event) => { box.pressedOutside = event.target === box; });
  box.addEventListener("click", (event) => { if (event.target === box && box.pressedOutside) closeWindow(); });
  open.push({ box, origin: document.activeElement, shut });
  history.pushState({ windows: open.length }, "");
  box.showModal();
  $("h2", box).focus({ preventScroll: true });
  return box;
}
// Takes off the window on top, and gives the focus back to what opened it
function dropWindow() {
  const { box, origin, shut } = open.pop();
  box.close();
  box.remove();
  shut?.();
  if (origin?.isConnected) origin.focus({ preventScroll: true });
  keepFocus(); // (What opened it may have been drawn again)
}
// Closes the window on top (or that many of them), by stepping back in the browser's history
function closeWindow(many = 1) {
  if (open.length && !afterClosing) {
    afterClosing = () => {};
    history.go(-Math.min(many, open.length));
  }
}
// Close every window, then go on (to another page, say)
function closeAll(then) {
  if (!open.length) return then();
  if (afterClosing) return;
  afterClosing = then;
  history.go(-open.length);
}
ACTIONS.close = () => closeWindow();
ACTIONS.open = (button, name, ...words) => showWindow(name, ...words);
// Opens one of the WINDOWS by its name
function showWindow(name, ...words) {
  const made = WINDOWS[name]?.(...words);
  if (made) return openWindow({ ...made, name });
}
// A window's own Save, Add, or Delete: the preview does everything but keep it
ACTIONS.save = (button, words = "Saved") => {
  closeWindow();
  changed(words);
};
// Asks first, the way the site does before anything that deletes. Asked by a window's own Delete, the yes closes that
// window too; asked by a row in one, it goes back to the window.
WINDOWS.sure = (title, words, yes, done) => ({ title, body: `<p>${words}</p>${buttons(btn(yes, `yes|${done}`, "no"), btn("Cancel", "close"))}` });
ACTIONS.yes = (button, done) => {
  const from = open[open.length - 1].origin;
  closeWindow(from?.closest("dialog") && from.parentElement.matches(".buttons") && !from.closest("li") ? 2 : 1);
  changed(done);
};

/* ===============================
 *  PICKING A DATE
 * =============================== */
let picking = null; // { shown: the month showing, picked, done(date) }

// The date picker's six weeks
function pickerDays() {
  const first = new Date(picking.shown.getFullYear(), picking.shown.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  return days.map((date) => {
    const classes = [date.getMonth() === first.getMonth() ? "" : "faint", sameDay(date, TODAY) ? "today" : ""].join(" ");
    return `<button type="button" class="pickerDay ${classes}" aria-label="${longDate(date)}, ${date.getFullYear()}" ${picking.picked && sameDay(date, picking.picked) ? "aria-current=\"date\"" : ""} data-do="pickedDay|${dateText(date)}" tabindex="-1">${date.getDate()}</button>`;
  }).join("");
}
// The date picker, with the focus on a day
function drawPicker(focusOn) {
  const box = $("dialog[data-name=datePicker]");
  const years = Array.from({ length: 12 }, (_, i) => String(TODAY.getFullYear() - 3 + i));
  const year = String(picking.shown.getFullYear());
  $(".windowBody", box).innerHTML = `<div class="pickerNav">${iconBtn("left", "The month before", "pickerStep|-1")}
    <select class="box" aria-label="Month" id="pickerMonth">${MONTH_NAMES.map((name, i) => `<option ${i === picking.shown.getMonth() ? "selected" : ""}>${name}</option>`).join("")}</select>
    <select class="box" aria-label="Year" id="pickerYear">${(years.includes(year) ? years : [year, ...years]).map((name) => `<option ${name === year ? "selected" : ""}>${name}</option>`).join("")}</select>
    ${iconBtn("right", "The next month", "pickerStep|1")}</div>
    <div class="pickerWeek" aria-hidden="true">${DAY_NAMES.map((name) => `<span>${name.slice(0, 3)}</span>`).join("")}</div>
    <div class="pickerDays" role="group" aria-label="${MONTH_NAMES[picking.shown.getMonth()]} ${year}">${pickerDays()}</div>
    <div class="buttons">${btn("Today", `pickedDay|${dateText(TODAY)}`)}${picking.clear ? btn("Clear", "pickedDay|") : ""}${ask("Tap a day to pick it. On a keyboard, the arrows move a day or a week, Page Up and Page Down a month, and Enter picks.")}</div>`;
  const wanted = focusOn || picking.picked || (picking.shown.getMonth() === TODAY.getMonth() && year === String(TODAY.getFullYear()) ? TODAY : new Date(picking.shown.getFullYear(), picking.shown.getMonth(), 1));
  const target = $(`[data-do="pickedDay|${dateText(wanted)}"].pickerDay`, box);
  if (target) {
    target.tabIndex = 0;
    if (focusOn) target.focus();
  }
}
// Opens the date picker, and hands the day picked to done
function pickDate(start, done, title = "Pick A Day", clear = false) {
  picking = { shown: start || TODAY, picked: start, done, clear };
  openWindow({ title, body: "", name: "datePicker" });
  drawPicker();
}
ACTIONS.pickDate = (button) => {
  const input = $("[data-date]", button.parentElement);
  pickDate(readDate(input.value), (date) => {
    input.value = date ? dateText(date) : "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, input.getAttribute("aria-label"), true);
};
ACTIONS.pickerStep = (button, step) => {
  const label = button.getAttribute("aria-label");
  picking.shown = new Date(picking.shown.getFullYear(), picking.shown.getMonth() + +step, 1);
  drawPicker();
  $(`dialog[data-name=datePicker] [aria-label="${label}"]`).focus();
};
ACTIONS.pickedDay = (button, text) => {
  const { done } = picking;
  closeAllBut(() => done(readDate(text)));
};
// Close the window on top, then go on
function closeAllBut(then) {
  if (afterClosing) return;
  afterClosing = then;
  history.back();
}
document.addEventListener("change", (event) => {
  if (event.target.id !== "pickerMonth" && event.target.id !== "pickerYear") return;
  const { id } = event.target;
  picking.shown = new Date(+$("#pickerYear").value, $("#pickerMonth").selectedIndex, 1);
  drawPicker();
  $(`#${id}`).focus();
});
document.addEventListener("keydown", (event) => {
  const from = event.target.closest?.(".pickerDay");
  if (!from) return;
  const now = readDate(from.dataset.do.split("|")[1]);
  const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -now.getDay(), End: 6 - now.getDay() };
  let next = event.key in steps ? addDays(now, steps[event.key]) : null;
  if (event.key === "PageUp") next = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
  if (event.key === "PageDown") next = new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
  if (!next) return;
  event.preventDefault();
  picking.shown = next;
  drawPicker(next);
});

/* ===============================
 *  PICKING A TIME (two wheels: the hour and the minutes)
 * =============================== */
let timing = null; // { hour (1 to 12), minute, half ("AM" or "PM"), button }

// One column of the time picker
function wheel(name, values, now) {
  return `<div class="wheel" role="radiogroup" aria-label="${name}">${values.map((value, i) => `<button type="button" class="wheelPick at${i}" role="radio" aria-checked="${value === now}" tabindex="${value === now ? 0 : -1}" data-do="${name === "Hour" ? "setHour" : "setMinute"}|${value}">${name === "Hour" ? value : two(value)}</button>`).join("")}<svg class="wheelHand" viewBox="0 0 100 100" aria-hidden="true"><path class="hand at${values.indexOf(now)}" d="M50 50V18"/></svg></div>`;
}
// The time picker, drawn again as its columns change
function drawTime(focusOn = "") {
  const box = $("dialog[data-name=timePicker]");
  const nearest = Math.floor(timing.minute / 5) * 5;
  $(".windowBody", box).innerHTML = `<div class="timeBig" aria-live="polite"><span>${timing.hour}</span>:<span>${two(timing.minute)}</span> <small>${timing.half}</small></div>
    <div class="wheels">${wheel("Hour", [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], timing.hour)}${wheel("Minutes", [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55], nearest)}</div>
    <div class="buttons"><div class="choice" role="radiogroup" aria-label="AM or PM">${["AM", "PM"].map((half) => `<button type="button" class="pick" role="radio" aria-checked="${half === timing.half}" tabindex="${half === timing.half ? 0 : -1}" data-do="setHalf|${half}">${half}</button>`).join("")}</div>${btn("Done", "timeDone", "main")}${ask("Tap a number on a wheel: the hour on the left, the minutes on the right.")}</div>`;
  if (focusOn) $(`[data-do="${focusOn}"]`, box)?.focus();
}
ACTIONS.pickTime = (button) => {
  const parts = /(\d+):(\d+) (AM|PM)/.exec(button.textContent) || [0, 9, 0, "AM"];
  timing = { hour: +parts[1], minute: +parts[2], half: parts[3], button };
  openWindow({ title: button.dataset.label, body: "", name: "timePicker" });
  drawTime();
};
ACTIONS.setHour = (button, value) => { timing.hour = +value; drawTime(button.dataset.do); };
ACTIONS.setMinute = (button, value) => { timing.minute = +value; drawTime(button.dataset.do); };
ACTIONS.setHalf = (button, value) => { timing.half = value; drawTime(button.dataset.do); };
ACTIONS.timeDone = () => {
  const { button } = timing;
  button.textContent = `${timing.hour}:${two(timing.minute)} ${timing.half}`;
  button.setAttribute("aria-label", `${button.dataset.label}, ${button.textContent}`);
  closeWindow();
};

/* ===============================
 *  LINE GRAPHS
 * =============================== */
const graphs = {}; // Each graph on the page, by its id: { lines, days, mode for each line }
const MODES = ["Separate", "Red", "Blue", "Hidden"];

// lines: [{ name, points }] (one point for each step from the first day to the last), first: days from today to start at
function graph(name, lines, { first = -90, last = 0, unit = "$" } = {}) {
  const id = newId("graph");
  graphs[id] = { name, lines, first, last, unit, modes: lines.map(() => "Separate") };
  return `<figure class="graph" id="${id}" data-graph>${graphInside(id)}</figure>`;
}
const reading = (value, unit) => unit === "$" ? money(value) : `${value}${unit}`;
const LEFT = 58; // Where a graph's lines start, past the amounts
// A graph's drawing, at the width it has
function graphDrawing(id) {
  const { name, lines, first, last, unit, modes, wide: WIDTH = 640 } = graphs[id];
  const HEIGHT = graphHeight(WIDTH), BOTTOM = 26;
  const all = lines.filter((line, i) => modes[i] !== "Hidden").flatMap((line) => line.points);
  const top = Math.max(0, ...all), low = Math.min(0, ...all), span = (top - low) || 1;
  const x = (i, count) => LEFT + i / (count - 1) * (WIDTH - LEFT - 12);
  const y = (value) => 10 + (top - value) / span * (HEIGHT - BOTTOM - 16);
  const short = (value) => unit !== "$" ? `${Math.round(value)}${unit}` : Math.abs(value) >= 1000 ? `${value < 0 ? "-" : ""}$${(Math.abs(value) / 1000).toFixed(1)}K` : `${value < 0 ? "-" : ""}$${Math.abs(Math.round(value))}`;
  const guides = [top, (top + low) / 2, low].map((value) => `<path class="guide" d="M${LEFT} ${y(value)}H${WIDTH - 12}"/><text x="${LEFT - 8}" y="${y(value) + 4}" text-anchor="end">${short(value)}</text>`).join("");
  const zero = low < 0 ? `<path class="zero" d="M${LEFT} ${y(0)}H${WIDTH - 12}"/>` : "";
  const paths = lines.map((line, i) => modes[i] === "Hidden" ? "" : `<path class="series s${i + 1} mode${modes[i]}" d="M${line.points.map((value, at) => `${x(at, line.points.length).toFixed(1)} ${y(value).toFixed(1)}`).join("L")}"/>`).join("");
  const labels = [first, Math.round((first + last) / 2), last].map((days, i) => `<text x="${x(i, 3)}" y="${HEIGHT - 6}" text-anchor="${["start", "middle", "end"][i]}">${mmdd(days)}</text>`).join("");
  return `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" tabindex="0" role="img" aria-label="${esc(name)}, from ${mmdd(first)} to ${mmdd(last)}. See The Numbers has it as a table.">${guides}${zero}${paths}${labels}<path class="cross" d="M0 0"/></svg>`;
}
// A graph with its key, the line that reads it, and its numbers as a table
function graphInside(id) {
  const { lines, first, last, unit, modes } = graphs[id];
  const legend = lines.length < 2 ? "" : `<div class="legend">${lines.map((line, i) => `<button type="button" class="legendItem" data-do="graphMode|${id}|${i}"><span class="swatch s${i + 1} mode${modes[i]}" aria-hidden="true"></span>${esc(line.name)}${modes[i] === "Separate" ? "" : ` <small>${modes[i]}</small>`}</button>`).join("")}${ask("Tap a name to go through Separate (its own line), Red, Blue, and Hidden. Lines set to Red or Blue share that color, so a few can be seen as one.")}</div>`;
  const steps = lines[0].points.length;
  const numbers = table(["Day", ...lines.map((line) => esc(line.name))], lines[0].points.map((_, at) => [mmdd(Math.round(first + at * (last - first) / (steps - 1))), ...lines.map((line) => reading(line.points[at], unit))]));
  return `${graphDrawing(id)}
    <p class="graphReads" aria-live="polite">${lines.length === 1 ? `${esc(lines[0].name)}: ` : ""}Tap or point at a day to read it, or use the arrow keys</p>${legend}
    <details class="numbers"><summary>See The Numbers</summary>${numbers}</details>`;
}
ACTIONS.graphMode = (button, id, which) => {
  graphs[id].modes[which] = MODES[(MODES.indexOf(graphs[id].modes[which]) + 1) % MODES.length];
  $(`#${id}`).innerHTML = graphInside(id);
  $(`[data-do="graphMode|${id}|${which}"]`).focus();
};
// A graph is drawn as wide as its place, so its words are the same size on a phone and across a page
const graphHeight = (wide) => Math.round(Math.min(300, Math.max(190, wide * 0.34)));
const graphSizes = new ResizeObserver((changes) => requestAnimationFrame(() => { // (Drawn in the next frame, or Safari reports an error)
  for (const { target, contentRect } of changes) {
    const its = graphs[target.id];
    const wide = Math.round(contentRect.width);
    if (!its || wide < 100 || Math.abs(wide - (its.wide || 640)) < 4) continue;
    its.wide = wide;
    const drawing = $("svg", target);
    const focused = document.activeElement === drawing;
    drawing.outerHTML = graphDrawing(target.id);
    if (focused) $("svg", target).focus({ preventScroll: true });
  }
}));
// Pointing at a graph (or the arrow keys on it) reads each line on that day
function readGraph(figure, at) {
  const { lines, first, last, unit, modes } = graphs[figure.id];
  const steps = lines[0].points.length;
  const spot = Math.max(0, Math.min(steps - 1, at));
  figure.dataset.at = spot;
  const words = lines.map((line, i) => modes[i] === "Hidden" ? "" : `${line.name} ${reading(line.points[spot], unit)}`).filter(Boolean).join(", ");
  $(".graphReads", figure).textContent = `${mmdd(Math.round(first + spot * (last - first) / (steps - 1)))}: ${words}`;
  const wide = graphs[figure.id].wide || 640;
  $(".cross", figure).setAttribute("d", `M${LEFT + spot / (steps - 1) * (wide - LEFT - 12)} 10V${graphHeight(wide) - 26}`);
}
for (const kind of ["pointermove", "pointerdown"]) document.addEventListener(kind, (event) => {
  const drawing = event.target.closest?.("[data-graph] > svg");
  if (!drawing) return;
  const area = drawing.getBoundingClientRect();
  const figure = drawing.parentElement;
  const steps = graphs[figure.id].lines[0].points.length;
  readGraph(figure, Math.round((event.clientX - area.left - LEFT) / (area.width - LEFT - 12) * (steps - 1)));
});
document.addEventListener("keydown", (event) => {
  const drawing = event.target.closest?.("[data-graph] > svg");
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!drawing || !step) return;
  event.preventDefault();
  readGraph(drawing.parentElement, Number(drawing.parentElement.dataset.at ?? -1) + step);
});
