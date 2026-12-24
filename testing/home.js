// Testing, Home: the calendar. Each week's In Bank is water across its days: high water is more money, a steep drop a big
// cost, and a dry day, red from the bottom, is below $0. A tapped day opens under the five weeks, so they stay together.
// All the way out, a day shows a mark for each kind of entry on it and how many there are (and on a computer their names);
// zoomed in at all, or held with the mouse, it shows every line in full.
"use strict";

const SUNDAY = addDays(TODAY, -TODAY.getDay()); // This week's Sunday: every day is counted from it
const TODAY_AT = TODAY.getDay();
const cal = {
  first: 0,           // The first day showing (always a Sunday), counted from this week's
  picked: null,       // The day that's open
  budget: true, calendar: true, meals: true, // What the days show
  holds: "In Bank",   // What In Bank shows: the budget's own account, or an Equity account
  zoom: 0,            // 0 all the way out, 1 closer, 2 closest
  asList: false,      // List Mode
  allHours: false,    // An open day shows all 24 hours
  dayList: false,     // An open day's calendar entries as a list
  adding: null,       // More Start Days: the days tapped so far
  warned: false,      // Bob's warning, over the calendar
  ahead: [2, "Months"], // How far Lowest looks past the five weeks
  seen: new Set()     // Reminders tapped once they're seen
};

const CALENDAR_PAGES = ["home", "quick-calendar"]; // (Quick Calendar never shows the budget)
const showsBudget = () => cal.budget && state.page !== "quick-calendar";
const place = (n) => (((n - SLIDE) % 35) + 35) % 35; // The sample month's day for any day
const dateAt = (n) => addDays(SUNDAY, n);
const atDate = (date) => Math.round((date - SUNDAY) / 86400000);
const holdsAt = (n) => cal.holds === "In Bank" ? IN_BANK[place(n)] : HOLDS[cal.holds].filter(([from]) => from <= place(n)).pop()[1];
const entriesAt = (n) => showsBudget() ? ENTRIES[place(n)] || [] : [];
const mealsAt = (n) => cal.meals ? MEALS[place(n)] || [] : [];
// A day's calendar entries, from the calendars that are showing
function eventsAt(n) {
  if (!cal.calendar) return [];
  const weekday = dateAt(n).getDay();
  const shifts = CALENDARS.work.shown && weekday > 0 && weekday < 6 ? [SHIFT] : [];
  return [...shifts, ...(EVENTS[place(n)] || [])].filter((event) => CALENDARS[event.on].shown);
}
const belowZero = (n) => showsBudget() && holdsAt(n) < 0;
const isShort = (n) => mealsAt(n).some((meal) => meal.short);
const hasPlaceholder = (n) => entriesAt(n).some((entry) => entry.placeholder);
const bellsAt = (n) => n < TODAY_AT ? [] : entriesAt(n).map((entry, i) => entry.bell ? `${n}-${i}` : "").filter(Boolean);
const waitingBell = (n) => bellsAt(n).some((key) => !cal.seen.has(key));
const totals = (n) => {
  const entries = entriesAt(n).filter((entry) => entry.type !== "transfer");
  const add = (some) => some.reduce((sum, entry) => sum + entry.amount, 0);
  return { costs: add(entries.filter((entry) => entry.amount < 0)), gains: add(entries.filter((entry) => entry.amount > 0)), transfers: add(entriesAt(n).filter((entry) => entry.type === "transfer")) };
};

/* ===============================
 *  A DAY'S LINES
 * =============================== */
const line = (kind, words, tone = "") => `<span class="line ${tone}">${mark(kind, 12)}<span>${words}</span></span>`;
const eventLine = (event, words) => `<span class="line eventLine ${CALENDARS[event.on].ink}">${mark("event", 12)}<span>${words}</span></span>`;

// Every line of a day, the way days have always listed them: what the budget works out, then each entry, then meals
// and the calendar's entries with their times
function fullLines(n) {
  const { costs, gains, transfers } = totals(n);
  const lines = [];
  if (showsBudget()) lines.push(line("bank", `${money(holdsAt(n))} ${cal.holds}`, "bright"));
  if (costs) lines.push(line("costs", `${money(costs)} Costs`));
  if (gains) lines.push(line("gains", `${money(gains)} Gains`));
  if (transfers) lines.push(line(transfers < 0 ? "transfersOut" : "transfersIn", `${money(transfers)} Transfers`));
  for (const entry of entriesAt(n)) lines.push(line(kindOf(entry), `${money(entry.amount)} ${esc(entry.title)}`, toneFor(entry)));
  for (const meal of mealsAt(n)) lines.push(line(meal.short ? "short" : "meal", mealName(meal), "tone-meal"));
  for (const event of eventsAt(n)) lines.push(eventLine(event, `<b>${event.from === undefined ? "All day" : hoursShort(event.from)}</b> ${esc(event.title)}`));
  return lines.join("");
}
const mealName = (meal) => `${esc(meal.title)}${meal.times ? ` x${meal.times}` : ""}`;

// All the way out: the budget's entries first, each kind of them (DAY_ORDER) as one mark with how many there are,
// and on a computer their names and what they add up to. Then each calendar entry and meal. Six fit: with more, five and
// how many are left.
const DAY_ORDER = ["cost", "gain", "asset", "putin", "tookout", "transferOut", "transferIn", "hiddenDown", "hiddenUp"];
const MOST_MARKS = 6;
function shortLines(n) {
  const kinds = DAY_ORDER.map((kind) => entriesAt(n).filter((entry) => kindOf(entry) === kind)).filter((some) => some.length);
  const all = [
    ...kinds.map((some) => {
      const tone = toneFor(some.find((entry) => !entry.placeholder) || some[0]);
      const names = some.map((entry) => `<span class="${entry.placeholder ? "tone-placeholder" : ""}">${esc(entry.title)}</span>`).join(", ");
      const total = some.reduce((sum, entry) => sum + entry.amount, 0);
      return { count: some.length, html: `<span class="short ${tone === "tone-placeholder" ? tone : ""}">${mark(kindOf(some[0]), 13)}<span class="howMany ${tone} ${some.length === 1 ? "one" : ""}">${some.length}</span><span class="shortName">${names}</span><span class="shortAmount ${tone}">${money(total)}</span></span>` };
    }),
    ...eventsAt(n).map((event) => ({ count: 1, html: `<span class="short eventLine ${CALENDARS[event.on].ink}">${mark("event", 13)}<span class="shortName">${esc(event.title)}${event.from === undefined ? "" : `, ${hoursShort(event.from)}`}</span></span>` })),
    ...mealsAt(n).map((meal) => ({ count: 1, html: `<span class="short tone-meal">${mark(meal.short ? "short" : "meal", 13)}<span class="shortName">${mealName(meal)}</span></span>` }))
  ];
  const shown = all.length > MOST_MARKS ? MOST_MARKS - 1 : all.length;
  const left = all.slice(shown).reduce((sum, one) => sum + one.count, 0);
  return all.slice(0, shown).map((one) => one.html).join("") + (left ? `<span class="more">+${left}<span class="shortName"> more</span></span>` : "");
}

// A day's words for a screen reader
function dayLabel(n) {
  const date = dateAt(n);
  const things = [...entriesAt(n).map((entry) => entry.title), ...eventsAt(n).map((event) => event.title), ...mealsAt(n).map((meal) => meal.title)];
  return [`${longDate(date)}${n === TODAY_AT ? ", today" : ""}`, showsBudget() ? `${cal.holds} ${money(holdsAt(n))}` : "", things.join(", ") || "nothing on it", waitingBell(n) ? "has a reminder" : "", belowZero(n) ? "below $0" : "", isShort(n) ? "the Pantry is short" : "", hasPlaceholder(n) ? "has a placeholder" : ""].filter(Boolean).join(". ");
}
const dayClasses = (n) => ["day", n < TODAY_AT ? "past" : "", n === TODAY_AT ? "today" : "", belowZero(n) ? "below" : "", isShort(n) ? "shortMeal" : "", hasPlaceholder(n) ? "unsure" : "", waitingBell(n) ? "bell" : "", n === cal.picked ? "on" : "", cal.adding?.has(n) ? "added" : ""].filter(Boolean).join(" ");

// The top of a day: its number, and what In Bank holds
function dayTop(n) {
  const date = dateAt(n);
  const number = date.getDate() === 1 ? `${MONTH_NAMES[date.getMonth()].slice(0, 3)} 1` : date.getDate();
  const holds = holdsAt(n);
  return `<span class="dayTop"><span class="dayNumber ${date.getDate() === 1 ? "first" : ""}">${number}</span>${waitingBell(n) ? mark("bell", 15) : ""}${showsBudget() ? `<span class="dayBank"><span class="exact">${money(holds)}</span><span class="about">${whole(holds)}</span></span>` : ""}</span>`;
}
const dayCell = (n) => `<button type="button" class="${dayClasses(n)}" data-day="${n}" data-do="pickDay|${n}" aria-label="${esc(dayLabel(n))}" ${cal.adding ? `aria-pressed="${cal.adding.has(n)}"` : `aria-expanded="${n === cal.picked}"`}>${dayTop(n)}<span class="dayShort">${shortLines(n)}</span><span class="dayFull">${fullLines(n)}</span></button>`;

/* ===============================
 *  THE WATER
 * =============================== */
// How high a week's water is on each of its days: between the least and the most there is from three weeks before it to
// three weeks after it, so a small budget's ups and downs show as well as a big one's. Below $0 is dry.
function waterHeight(week) {
  const near = Array.from({ length: 49 }, (_, i) => holdsAt(week - 21 + i));
  const most = Math.max(...near), least = Math.max(0, Math.min(...near));
  const room = cal.picked === null ? 52 : 30; // (At its highest it's just under a day's first line, and the weeks are shorter over an open day)
  return (n) => holdsAt(n) < 0 ? -6 : 8 + (most > least ? (holdsAt(n) - least) / (most - least) : 0.5) * room;
}
// A week's water: its edge goes from the middle of the day before it to the middle of the day after it, in curves, or in
// the straight lines or steps of a theme with sharp corners
const WATER_SHAPES = { digital: "steps", spooky: "straight", mechanical: "straight" };
function water(week) {
  if (!showsBudget()) return "";
  const from = waterHeight(week);
  const height = (n) => (100 - from(n)).toFixed(1);
  const shape = WATER_SHAPES[document.documentElement.dataset.look];
  let edge = `M-50 ${height(week - 1)}`;
  for (let i = 0; i <= 7; i += 1) {
    const [before, now, middle] = [height(week + i - 1), height(week + i), i * 100];
    edge += shape === "steps" ? ` H${middle - 17} V${((+before * 2 + +now) / 3).toFixed(1)} H${middle + 17} V${now} H${middle + 50}`
      : shape === "straight" ? ` L${middle + 50} ${now}`
      : ` C${middle} ${before} ${middle} ${now} ${middle + 50} ${now}`;
  }
  return `<svg class="water" aria-hidden="true" viewBox="0 0 700 100" preserveAspectRatio="none"><defs><linearGradient id="depth${week}" x2="0" y2="1"><stop class="shallow"/><stop class="bottom" offset="1"/></linearGradient></defs><path fill="url(#depth${week})" d="${edge} L750 112 L-50 112 Z"/><path class="edge" d="${edge}"/></svg>`;
}

/* ===============================
 *  AN OPEN DAY (under the five weeks)
 * =============================== */
const entryTools = (n, i, entry) => entry.bell && n >= TODAY_AT ? `<button type="button" class="bellBtn" aria-pressed="${cal.seen.has(`${n}-${i}`)}" aria-label="Reminder for ${esc(entry.title)}: ${cal.seen.has(`${n}-${i}`) ? "seen" : "tap once you've seen it"}" title="${esc(entry.bell)}" data-do="seeBell|${n}-${i}">${mark(cal.seen.has(`${n}-${i}`) ? "seen" : "bell", 16)}</button>` : "";

// Which way an entry with an Equity account goes: a transfer out of In Bank goes to it, and a hidden cost comes from it
const toOrFrom = (entry) => (entry.type === "transfer") === (entry.amount < 0) ? "to" : "from";
// An open day's row for one entry
function entryRow(n, i, entry) {
  const about = [typeWords(entry), entry.often, entry.account ? `${toOrFrom(entry)} ${entry.account}` : "", entry.placeholder ? "placeholder" : "", entry.from ? `from ${entry.from}` : "", entry.note ? "has a note" : ""].filter(Boolean).join(", ");
  return row({ lead: mark(kindOf(entry), 18), name: esc(entry.title), about: esc(about), right: money(entry.amount), tone: toneFor(entry), action: `open|entry|${n}|${i}`, side: entryTools(n, i, entry), more: `data-entry="money|${n}|${i}"` });
}

// The calendar's entries beside their hours: ones at the same time side by side, with the time it takes to get there
// fainter above them
function hours(n) {
  const timed = eventsAt(n).filter((event) => event.from !== undefined);
  const allDay = eventsAt(n).filter((event) => event.from === undefined);
  const gone = (GONE[place(n)] || []).filter(() => n >= 0).map((one) => `<p class="hint goneLine">${one.moved === undefined ? "Deleted for this day" : `Moved to ${shortDate(dateAt(n + one.moved - place(n)))}`}: ${esc(one.title)} <button type="button" class="linkBtn" data-do="changed|Put ${esc(one.title)} back on ${shortDate(dateAt(n))}">Put it back</button></p>`).join("");
  const chips = gone + allDay.map((event) => `<button type="button" class="chip ${CALENDARS[event.on].ink}" data-do="open|event|${n}|${eventsAt(n).indexOf(event)}">All day: ${esc(event.title)}</button>`).join("");
  if (!timed.length) return chips + (allDay.length ? "" : `<p class="hint">Nothing with a time on this day.</p>`);
  const from = cal.allHours ? 0 : Math.max(0, Math.floor(Math.min(...timed.map((event) => event.from - (event.travel || 0)))) - 1);
  const to = cal.allHours ? 24 : Math.min(24, Math.ceil(Math.max(...timed.map((event) => event.to))) + 1);
  const at = (time) => (time - from) / (to - from) * 100;
  const lanes = [];
  const placed = timed.map((event) => {
    const start = event.from - (event.travel || 0);
    let lane = lanes.findIndex((end) => end <= start);
    if (lane < 0) lane = lanes.push(0) - 1;
    lanes[lane] = event.to;
    return { event, lane, start };
  });
  const width = 100 / lanes.length;
  const blocks = placed.map(({ event, lane, start }) => `<button type="button" class="block ${CALENDARS[event.on].ink}" data-entry="event|${n}|${eventsAt(n).indexOf(event)}" data-css="top: ${at(start)}%; height: ${Math.max(at(event.to) - at(start), 100 / (to - from) / 2)}%; left: ${lane * width}%; width: ${width}%" data-do="open|event|${n}|${eventsAt(n).indexOf(event)}">${event.travel ? `<span class="travel" data-css="height: ${event.travel / (event.to - start) * 100}%">${Math.round(event.travel * 60)} min to get there</span>` : ""}<span class="blockName">${esc(event.title)}</span><span>${HOURS(event.from)} to ${HOURS(event.to)}</span></button>`).join("");
  const marks = Array.from({ length: to - from + 1 }, (_, i) => `<span class="hour" data-css="top: ${i / (to - from) * 100}%">${hoursShort((from + i) % 24)}</span>`).join("");
  const time = new Date().getHours() + new Date().getMinutes() / 60;
  const now = n === TODAY_AT && time >= from && time <= to ? `<span class="now" data-css="top: ${at(time)}%"><span>${HOURS(time)}</span></span>` : "";
  return `${chips}<div class="hours ${cal.allHours ? "all" : ""}" data-css="--hours: ${to - from}">${marks}<div class="blocks">${blocks}</div>${now}</div>`;
}
const eventRows = (n) => rows(eventsAt(n).map((event, i) => row({ lead: `<span class="${CALENDARS[event.on].ink}">${mark("event", 18)}</span>`, name: esc(event.title), about: `${event.from === undefined ? "All day" : `${HOURS(event.from)} to ${HOURS(event.to)}`}, ${CALENDARS[event.on].name}`, action: `open|event|${n}|${i}`, more: `data-entry="event|${n}|${i}"` })));

const checks = (where) => `<div class="checks" role="group" aria-label="What the calendar shows">${[["budget", "$", "The budget"], ["calendar", icon("calendar", 18), "The calendar"], ["meals", icon("kitchen", 18), "Meals"]].filter(([key]) => key !== "budget" || state.page !== "quick-calendar").map(([key, face, label]) => `<button type="button" class="check" role="checkbox" aria-checked="${cal[key]}" aria-label="${label}" title="${label}" data-do="showKind|${key}|${where}"><span class="checkTick" aria-hidden="true">${icon(cal[key] ? "check" : "close", 14)}</span>${face}</button>`).join("")}</div>`;

// The day that's open, under the weeks
function openDay(n) {
  const date = dateAt(n);
  const { costs, gains, transfers } = totals(n);
  const sums = [costs ? `Costs ${money(costs)}` : "", gains ? `Gains ${money(gains)}` : "", transfers ? `Transfers ${money(transfers)}` : ""].filter(Boolean).join(", ");
  const events = eventsAt(n);
  const meals = mealsAt(n);
  const shorts = meals.filter((meal) => meal.short);
  const bob = belowZero(n) && place(n) === LOWEST_PLACE ? `<div class="bobSays"><img src="/Resources/Bob.webp" alt="Bob" width="52" height="52"><p>This is one day before a paycheck. Dated the next day instead, the dentist leaves $446.26 at the lowest.</p></div>` : "";
  return `<section class="openDay" id="openDay" aria-label="${longDate(date)}">
    <div class="openHead">
      <div class="openName">${iconBtn("left", "The day before", "stepDay|-1")}<h2 tabindex="-1">${longDate(date)}${n === TODAY_AT ? " <small>Today</small>" : ""}</h2>${iconBtn("right", "The next day", "stepDay|1")}</div>
      <div class="openTools">${checks("day")}${iconBtn("plus", `New entry on ${longDate(date)}`, `open|newEntry|${n < TODAY_AT || !showsBudget() ? "Calendar Entry" : "Budget Entry"}|${n}`)}<button type="button" class="iconBtn askBtn big" aria-label="What can I do here?" data-do="open|help|day">?</button>${iconBtn("close", "Close the day", "closeDay")}</div>
    </div>
    <div class="openBody">
      ${showsBudget() ? `<div class="openMoney">
        <button type="button" class="bigBank ${holdsAt(n) < 0 ? "tone-below" : ""}" data-do="open|setBank|${n}"><span class="hint">${cal.holds} at the end of the day</span><span class="bigNumber">${money(holdsAt(n))}</span></button>
        ${sums ? `<p class="hint">${sums}</p>` : ""}
        ${entriesAt(n).length ? rows(entriesAt(n).map((entry, i) => entryRow(n, i, entry))) : `<p class="hint">No entries on this day.</p>`}
        ${bob}
      </div>` : ""}
      ${cal.calendar ? `<div class="openHours"><div class="openTitle"><h3>Calendar</h3>${events.some((event) => event.from !== undefined) ? `${tick("List", cal.dayList, "dayAsList")}${cal.dayList ? "" : tick("All 24 hours", cal.allHours, "dayAllHours")}` : ""}</div>${cal.dayList && events.length ? eventRows(n) : hours(n)}</div>` : ""}
      ${cal.meals ? `<div class="openMeals"><h3>Meals</h3>${meals.length ? rows(meals.map((meal, i) => row({ lead: mark(meal.short ? "short" : "meal", 18), name: mealName(meal), about: meal.short ? `The Pantry is short: ${meal.short}` : meal.often || "The Pantry has everything", action: `open|meal|${n}|${i}`, more: `data-entry="meal|${n}|${i}"` }))) : `<p class="hint">No meals on this day.</p>`}${shorts.length ? link("See The Shopping List", "lists", "textLink") : ""}</div>` : ""}
    </div>
  </section>`;
}

/* ===============================
 *  THE PAGE
 * =============================== */
const monthShowing = () => { const date = dateAt(cal.first + 6); return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`; };

// The whole calendar: its names of the days, its five weeks, and the day that's open
function calendarHtml() {
  const weeks = [0, 1, 2, 3, 4].map((week) => cal.first + week * 7);
  if (cal.asList) return `<ol class="dayList">${weeks.flatMap((week) => [0, 1, 2, 3, 4, 5, 6].map((i) => listDay(week + i))).join("")}</ol>`;
  const body = weeks.map((week) => `<div class="week">${water(week)}${[0, 1, 2, 3, 4, 5, 6].map((i) => dayCell(week + i)).join("")}</div>`).join("");
  return `<div class="calScroll"><div class="calGrid zoom${cal.zoom}"><div class="weekdays" aria-hidden="true">${DAY_NAMES.map((name) => `<span>${name.slice(0, 3)}</span>`).join("")}</div>${body}</div></div>${cal.picked !== null && !cal.adding ? openDay(cal.picked) : ""}`;
}
// List Mode: the same days as one list, with a line for now among today's
function listDay(n) {
  const nowIs = new Date().getHours() + new Date().getMinutes() / 60;
  const later = eventsAt(n).findIndex((event) => event.from > nowIs);
  const nowLine = `<p class="listNow"><span>Now, ${HOURS(nowIs)}</span></p>`;
  const lines = [...entriesAt(n).map((entry, i) => [`open|entry|${n}|${i}`, `money|${n}|${i}`, line(kindOf(entry), `${money(entry.amount)} ${esc(entry.title)}`, toneFor(entry))]), ...mealsAt(n).map((meal, i) => [`open|meal|${n}|${i}`, `meal|${n}|${i}`, line(meal.short ? "short" : "meal", mealName(meal), "tone-meal")]), ...eventsAt(n).map((event, i) => [`open|event|${n}|${i}`, `event|${n}|${i}`, eventLine(event, `<b>${event.from === undefined ? "All day" : HOURS(event.from)}</b> ${esc(event.title)}`)])].map(([action, entry, words]) => `<button type="button" class="listLine" data-entry="${entry}" data-do="${action}">${words}</button>`);
  if (n === TODAY_AT) lines.splice(later < 0 ? lines.length : lines.length - eventsAt(n).length + later, 0, nowLine);
  return `<li class="${dayClasses(n).replace("day", "listDay")}" data-day="${n}"><div class="listHead"><button type="button" class="listName" data-do="listOpen|${n}">${dayTop(n)}<span>${DAY_NAMES[dateAt(n).getDay()]}</span></button>${iconBtn("plus", `New entry on ${longDate(dateAt(n))}`, `open|newEntry|Budget Entry|${n}`)}</div>${lines.join("") || `<p class="hint listNone">Nothing on this day</p>`}</li>`;
}

const LAST_SHOWN = () => cal.first + 34;
const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"; };
const bobMessage = () => `${greeting()}! Keep in mind: In Bank goes to -$38.15 on ${shortDate(dateAt(LOWEST_PLACE + SLIDE))}, one day before a paycheck. "My focus is steady and kind."`;

PAGES.home = {
  title: "Home",
  top: () => `<button type="button" class="monthBtn" data-do="pickMonth" aria-label="${monthShowing()}, pick a day to go to"><h1>${monthShowing()}</h1>${icon("down", 18)}</button>
    <span class="steps">${iconBtn("left", "The month before", "stepMonth|-1")}${btn("Today", "goToday", "plain")}${iconBtn("right", "The next month", "stepMonth|1")}</span>`,
  figures: () => `<button type="button" class="figure" data-do="open|setBank|${TODAY_AT}"><span>In Bank today</span><b>${money(IN_BANK[TODAYS_PLACE])}</b></button>
    <button type="button" class="figure ${IN_BANK[LOWEST_PLACE] < 0 ? "low" : ""}" data-do="open|lowest"><span>Lowest, ${shortDate(dateAt(LOWEST_PLACE + SLIDE))}</span><b>${money(IN_BANK[LOWEST_PLACE])}</b></button>
    <button type="button" class="btn viewBtn" data-do="open|view">${icon("eye", 18)}View</button>`,
  draw: () => state.loading ? `<p class="loading" role="status"><span class="loadingRing"></span>Loading your calendar</p>` : `${state.start ? startCard() : ""}${state.waiting ? waitingCard() : ""}${cal.warned ? bobWarning() : ""}<div id="calendar" class="${cal.picked === null ? "" : "dayOpen"}" data-card="Calendar">${calendarHtml()}</div>
    <div class="under"><div class="bobLine" data-card="Bob"><img src="/Resources/Bob.webp" alt="" width="56" height="56"><p>${esc(bobMessage())} ${link("More From Bob", "bob", "textLink")}</p></div></div>`,
  shown: () => watchPinch()
};

// Draws the calendar again in place, keeping the keyboard's place on the same day or button
function redrawHome({ focus = "" } = {}) {
  if (!CALENDAR_PAGES.includes(state.page)) return;
  const tall = $(".week")?.offsetHeight;
  const scroller = $(".calScroll");
  const across = scroller ? scroller.scrollLeft : 0;
  drawPage({ keepScroll: true });
  if ($(".calScroll")) $(".calScroll").scrollLeft = across;
  if (focus) $(focus)?.focus({ preventScroll: true });
  return tall;
}
// The weeks' heights ease from what they were (after anything that measures the page, since it changes their heights)
function easeWeeks(tall) {
  const week = $(".week")?.offsetHeight;
  if (!tall || !week || Math.abs(tall - week) < 8 || lessMotion()) return;
  for (const row of $$(".week")) row.animate([{ minHeight: `${tall}px` }, { minHeight: `${week}px` }], { duration: 220, easing: "ease-out" });
}

/* ===============================
 *  WHAT ITS BUTTONS DO
 * =============================== */
// (Going from day to day leaves the page where it is: the open day is always in the same place)
function showDay(n, { focus = true, scroll = true } = {}) {
  cal.picked = n;
  if (n < cal.first || n > LAST_SHOWN()) cal.first = Math.floor(n / 7) * 7;
  const tall = redrawHome();
  const opened = $("#openDay");
  if (!opened) return;
  if (focus) $("h2", opened).focus({ preventScroll: true });
  if (!scroll) return;
  // (The weeks at the top of the screen and the day under them, or further when the screen is short)
  const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
  const by = Math.max($("#calendar").getBoundingClientRect().top - top, opened.getBoundingClientRect().top - innerHeight + Math.min(330, innerHeight * 0.45));
  window.scrollBy({ top: by, behavior: lessMotion() ? "auto" : "smooth" });
  easeWeeks(tall);
}
ACTIONS.pickDay = (button, n) => {
  if (lens.held) return; // (The mouse was let go after holding: that magnified it, and isn't a tap)
  if (cal.adding) {
    if (cal.adding.has(+n)) cal.adding.delete(+n);
    else cal.adding.add(+n);
    drawAddBar();
    return redrawHome({ focus: `[data-day="${n}"]` });
  }
  if (cal.picked === +n) return ACTIONS.closeDay();
  showDay(+n);
};
ACTIONS.closeDay = () => {
  const n = cal.picked;
  cal.picked = null;
  const tall = redrawHome({ focus: `[data-day="${n}"]` });
  $(`[data-day="${n}"]`)?.scrollIntoView({ block: "nearest" });
  easeWeeks(tall);
};
ACTIONS.stepDay = (button, step) => {
  showDay(cal.picked + +step, { focus: false, scroll: false });
  $(`#openDay [data-do="stepDay|${step}"]`).focus({ preventScroll: true });
};
ACTIONS.listOpen = (button, n) => { cal.asList = false; showDay(+n); };
// Opens a picked day, in the five weeks that hold it
function goToDate(date) {
  cal.first = Math.floor(atDate(date) / 7) * 7;
  showDay(atDate(date));
}
ACTIONS.pickMonth = () => pickDate(cal.picked === null ? null : dateAt(cal.picked), (date) => date && goToDate(date), "Go To A Day");
ACTIONS.stepMonth = (button, step) => {
  const now = dateAt(cal.first + 6);
  const first = new Date(now.getFullYear(), now.getMonth() + +step, 1);
  cal.first = Math.floor(atDate(first) / 7) * 7;
  cal.picked = null;
  redrawHome({ focus: `[aria-label="${button.getAttribute("aria-label")}"]` });
};
ACTIONS.goToday = () => {
  cal.first = 0;
  cal.picked = null;
  redrawHome({ focus: `[data-day="${TODAY_AT}"]` });
};
ACTIONS.showKind = (button, kind, where) => {
  cal[kind] = !cal[kind];
  redrawHome({ focus: where === "day" ? `#openDay [data-do="showKind|${kind}|day"]` : "" });
  if (where !== "day") button.outerHTML = $(`[data-do="showKind|${kind}|${where}"]`, parse(checks(where))).outerHTML;
};
const parse = (html) => { const holder = document.createElement("div"); holder.innerHTML = html; return holder; };
ACTIONS.dayAsList = () => { cal.dayList = !cal.dayList; redrawHome({ focus: "#openDay .openHours .tick" }); };
ACTIONS.dayAllHours = () => { cal.allHours = !cal.allHours; redrawHome({ focus: "#openDay .openHours .tick:nth-of-type(2)" }); };
ACTIONS.seeBell = (button, key) => {
  if (cal.seen.has(key)) cal.seen.delete(key);
  else cal.seen.add(key);
  redrawHome({ focus: `[data-do="seeBell|${key}"]` });
};
// Zooms the calendar in or out
function setZoom(zoom) {
  cal.zoom = Math.max(0, Math.min(2, zoom));
  redrawHome();
}
document.addEventListener("chosen", (event) => {
  if (event.target.dataset.name === "zoom") setZoom(+event.detail);
});
ACTIONS.listMode = () => { cal.asList = !cal.asList; cal.picked = null; redrawHome(); };
ACTIONS.showCalendar = (button, key) => { CALENDARS[key].shown = button.getAttribute("aria-checked") === "true"; redrawHome(); };
document.addEventListener("change", (event) => {
  if (!event.target.matches?.("[data-name=holds]")) return;
  cal.holds = event.target.value.replace(" (Default)", "");
  redrawHome();
});

// More Start Days: the calendar comes in front, and each tapped day is one more to add the entry on
ACTIONS.moreDays = () => closeAll(() => {
  cal.adding = cal.adding || new Set();
  cal.picked = null;
  cal.asList = false;
  go("home");
  drawAddBar();
  say("Tap each day to add it on too");
});
// The bar that counts the days picked for one entry
function drawAddBar() {
  $("#addBar")?.remove();
  if (!cal.adding) return;
  const bar = parse(`<div id="addBar" role="region" aria-label="More start days"><span id="addCount" role="status">${cal.adding.size} more day${cal.adding.size === 1 ? "" : "s"}</span>${btn("Done", "daysAdded", "main")}</div>`).firstElementChild;
  document.body.append(bar);
}
ACTIONS.daysAdded = () => {
  state.moreDays = [...cal.adding].sort((a, b) => a - b);
  cal.adding = null;
  drawAddBar();
  redrawHome();
  showWindow("newEntry", "Budget Entry", TODAY_AT);
};
ACTIONS.dropDay = (button, n) => { state.moreDays = state.moreDays.filter((one) => one !== +n); button.parentElement.remove(); };

// The left and right arrow keys go from an open day to the next, and so does a finger's swipe across it
document.addEventListener("keydown", (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (open.length || event.target.closest?.("input, select, textarea, [role=radio]")) return;
  if (step && cal.picked !== null && event.target.closest?.("#openDay")) { event.preventDefault(); showDay(cal.picked + step, { scroll: false }); }
  if (step && event.target.matches?.(".day")) { event.preventDefault(); $(`[data-day="${+event.target.dataset.day + step}"]`)?.focus(); }
  const row = { ArrowUp: -7, ArrowDown: 7 }[event.key];
  if (row && event.target.matches?.(".day")) { event.preventDefault(); $(`[data-day="${+event.target.dataset.day + row}"]`)?.focus(); }
  if (event.key === "Escape" && cal.adding) ACTIONS.daysAdded();
  else if (event.key === "Escape" && cal.picked !== null && CALENDAR_PAGES.includes(state.page)) ACTIONS.closeDay();
});
let swipe = null;
document.addEventListener("touchstart", (event) => {
  const inDay = event.touches.length === 1 && event.target.closest?.("#openDay");
  swipe = inDay ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
}, { passive: true });
document.addEventListener("touchend", (event) => {
  if (!swipe) return;
  const across = event.changedTouches[0].clientX - swipe.x, down = event.changedTouches[0].clientY - swipe.y;
  swipe = null;
  if (Math.abs(across) > 60 && Math.abs(across) > Math.abs(down) * 2) showDay(cal.picked + (across < 0 ? 1 : -1), { focus: false, scroll: false });
}, { passive: true });

/* ===============================
 *  THE MAGNIFYING GLASS (hold a day, then slide across the others) AND PINCHING
 * =============================== */
const lens = { timer: 0, on: false, held: false, touch: null };

// Puts the magnifying glass over a day
function moveLens(n) {
  let glass = $("#lens");
  if (!glass) {
    glass = document.createElement("div");
    glass.id = "lens";
    glass.setAttribute("aria-hidden", "true");
    document.body.append(glass);
  }
  if (glass.dataset.day === String(n)) return;
  glass.dataset.day = n;
  glass.className = dayClasses(n);
  glass.innerHTML = `<span class="lensDate">${dateText(dateAt(n)).slice(0, 5)} ${DAY_NAMES[dateAt(n).getDay()].slice(0, 3)}</span>${fullLines(n)}`;
  const area = $(`.day[data-day="${n}"]`).getBoundingClientRect();
  const width = Math.min(Math.max(area.width * 2, 250), innerWidth - 16);
  glass.style.width = `${width}px`;
  glass.style.minHeight = `${Math.min(area.height * 1.6, 260)}px`;
  const left = Math.max(8, Math.min(area.left + area.width / 2 - width / 2, innerWidth - width - 8));
  const above = lens.touch ? area.top - glass.offsetHeight - 12 : area.top + area.height / 2 - glass.offsetHeight / 2;
  glass.style.left = `${left}px`;
  glass.style.top = `${Math.max(8, Math.min(above, innerHeight - glass.offsetHeight - 8))}px`;
}
// Puts the magnifying glass away
function dropLens() {
  clearTimeout(lens.timer);
  if (!lens.on) return;
  lens.on = false;
  $("#lens")?.remove();
  lens.held = true; // (Until the click that comes with letting go has passed)
  setTimeout(() => { lens.held = false; }, 60);
}
const dayUnder = (x, y) => document.elementFromPoint(x, y)?.closest?.(".day:not(#lens)");

document.addEventListener("pointerdown", (event) => {
  const cell = event.target.closest?.(".calGrid .day");
  if (!cell || event.button !== 0 || cal.adding) return;
  if (event.pointerType === "mouse") event.preventDefault(); // (Sliding shouldn't select the days' words)
  lens.touch = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
  clearTimeout(lens.timer);
  lens.timer = setTimeout(() => { lens.on = true; moveLens(+cell.dataset.day); }, lens.touch ? 380 : 160); // (A tap is shorter than a hold)
});
document.addEventListener("pointermove", (event) => {
  if (lens.touch && !lens.on && Math.hypot(event.clientX - lens.touch.x, event.clientY - lens.touch.y) > 10) clearTimeout(lens.timer);
  if (!lens.on) return;
  const cell = dayUnder(event.clientX, event.clientY);
  if (cell) moveLens(+cell.dataset.day);
});
document.addEventListener("pointerup", dropLens);
document.addEventListener("pointercancel", () => { if (!lens.touch || !lens.on) dropLens(); });
document.addEventListener("touchmove", (event) => { if (lens.on && event.cancelable) event.preventDefault(); }, { passive: false });
document.addEventListener("touchend", dropLens);

// Pinched in at all, the days show every line in full (they're small, and the pinch makes them big enough to read)
function watchPinch() {
  const pinched = !!window.visualViewport && visualViewport.scale > 1.08;
  $("#calendar")?.classList.toggle("pinched", pinched);
}
window.visualViewport?.addEventListener("resize", watchPinch);
