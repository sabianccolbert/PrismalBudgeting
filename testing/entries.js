// Testing, the entry windows: New Entry's four forms (budget, calendar, meal, and list), an entry's options, a day's In
// Bank, the held-down quick menu, and the windows the bar at the top opens (View, Lowest, Search, Changes, budgets).
"use strict";

const inBusiness = () => state.budget === "The Shop"; // The example budget with Business Mode on
const ACCOUNT_NAMES = ACCOUNTS.filter((account) => account.name).map((account) => account.name);
const TITLES = ["Groceries", "Coffee", "Gas", "Rent", "Paycheck", "Pharmacy", "Haircut", "Phone", "Lunch", "Dinner Out", "Electric", "Internet"];
const titleBox = (value, label = "Title", example = "Coffee") => field(label, box(value, example, `data-title list="titles" maxlength="100"`));
const titlesList = `<datalist id="titles">${TITLES.map((title) => `<option value="${title}"></option>`).join("")}</datalist>`;

/* ===============================
 *  THE FORMS' SHARED PARTS (in the order every form asks)
 * =============================== */
const TYPE_HELP = `<b>Regular</b> changes In Bank and counts as a cost or a gain. <b>Hidden</b> counts, but leaves In Bank alone, like spending cash. <b>Transfer</b> goes between your own accounts: it changes In Bank, and isn't a cost or a gain. <b>Auto</b> takes the type of an entry with the same title that day, or Regular.`;
const PEOPLE = `<datalist id="people"><option value="Alex"></option><option value="Jordan"></option></datalist>`; // (Who a budget is already shared with)
const BUSINESS_HELP = ` <b>Asset</b> is something the business keeps, <b>Contribution</b> is an owner's money put in, and <b>Distribution</b> is money an owner takes out.`;

// The refraction type, and the parts of the form each type needs
function typeFields({ picked = "Regular", account = "None", from = "In Bank", auto = false } = {}) {
  const options = [...(auto ? [["Auto", "Auto"]] : []), ["Regular", `${mark("regular")}Regular`], ["Hidden", `${mark("hidden")}Hidden`], ["Transfer", `${mark("transfer")}Transfer`],
    ...(inBusiness() ? [["Asset", `${mark("asset")}Asset`], ["Contribution", `${mark("putin")}Contribution`], ["Distribution", `${mark("tookout")}Distribution`]] : [])];
  return `${group(`Refraction Type ${ask(TYPE_HELP + (inBusiness() ? BUSINESS_HELP : ""))}`, choice("type", options, picked, "Refraction Type"))}
    <div class="two" data-when="type=Hidden,Transfer">${field("Equity account", list(["None", ...ACCOUNT_NAMES], account))}<div data-when="type=Transfer">${field("From", list(["In Bank", ...ACCOUNT_NAMES], from))}</div></div>
    <div data-when="type=Contribution,Distribution">${field("Owner", list(["Sam, 60%", "Alex, 40%"]))}</div>
    <div data-when="type=Asset,Contribution,Distribution">${toggle("No money went through the business's account", false, "Like something an owner gave, or a cost an owner paid themselves: In Bank stays the same")}</div>`;
}
const amountField = (amount = "", label = "Amount", signs = ["Cost", "Gain"]) => group(label, `<div class="amountRow">${choice("sign", [[signs[0], `${mark("cost")}${signs[0]}`], [signs[1], `${mark("gain")}${signs[1]}`]], amount > 0 ? signs[1] : signs[0], signs.join(" or "))}${moneyBox(amount === "" ? "" : Math.abs(amount).toFixed(2), label)}</div><div data-when="type=Hidden,Transfer">${toggle("A percent of the account instead", false, "Worked out again each day, like 10% of a card's balance", "percent")}<div data-when="percent=on">${field("Percent of its balance", `<span class="unitBox">${box("10", "10", `inputmode="decimal"`)}<span>%</span></span>`)}</div></div>`);
const moreDays = () => `<div class="field"><span class="label">More Start Days</span><div class="chips">${state.moreDays.map((n) => `<span class="dayChip">${shortDate(dateAt(n))}<button type="button" class="chipDrop" aria-label="Take off ${longDate(dateAt(n))}" data-do="dropDay|${n}">${icon("close", 14)}</button></span>`).join("")}${btn("Tap To Add", "moreDays", "small")}</div></div>`;
const placeholderFields = (on = false) => toggle("Placeholder", on, "Expected, but not known yet: it shows in yellow, and is deleted once its day passes", "placeholder") + `<div data-when="placeholder=on">${field("Delete it after", dateBox("", "Last day"))}</div>`;
// A recurring placeholder's days are each deleted some days before they come, unless something fills them in
const repeatingPlaceholder = (on = false) => toggle("Placeholder", on, "Expected, but not known yet: it shows in yellow", "placeholder") + `<div data-when="placeholder=on">${group("Delete each one", `<div class="everyRow">${box("0", "0", `inputmode="numeric" aria-label="How many days before it's deleted"`)}<span class="wideWord">days before its day. 0 is once the day passes.</span></div>`)}</div>`;
// Reminders: as many as you like, each with a time of its own
const remindLine = (when = "On the day") => `<div class="remindLine" data-line>${list(["On the day", "The day before", "2 days before", "3 days before", "A week before", "2 weeks before", "A month before"], when, "When")}${timeBox("9:00 AM", "Reminder time")}${iconBtn("close", "Take off this reminder", "dropLine")}</div>`;
const remindFields = (words = "") => toggle("Remind me", !!words, "", "remind") + `<div data-when="remind=on">${remindLine(words || "On the day")}${btn(`${icon("plus", 16)}Add A Reminder`, "addLine|remind", "small")}</div>`;
const waveField = () => field(`Wavelength ${ask("What the money is for, for Bob's Wavelength Planning. Change what they are on Bob's page.")}`, list(["Needs", "Wants", "Future", "Undefined"])) + toggle(`Per Title`, false, "On, every entry with this title goes on it, past and future. Off, only this one");
const noteFields = (note = "") => `<details class="noteBox" ${note ? "open" : ""}><summary>${icon("note", 18)}${note ? "Its Note" : "Add A Note"}</summary>${area(note, "Anything to remember about it")}</details>`;
// Every so many days, weeks, or months ("Every 3 weeks" fills it in)
const everyFields = (often = "Every week") => `<div class="everyRow"><span>Every</span>${box(/\d+/.exec(often)?.[0] || "1", "1", `inputmode="numeric" aria-label="How many days, weeks, or months"`)}${list(["Days", "Weeks", "Months"], /day/.test(often) ? "Days" : /week/.test(often) ? "Weeks" : "Months", "Days, weeks, or months")}</div>`;
const repeatFields = (often = "") => toggle("Repeat", !!often, "", "repeat") + `<div class="two" data-when="repeat=on">${group("Frequency", everyFields(often || "Every week"))}${field("End repeat", dateBox("", "End repeat"))}</div>`;

const alertLine = (many = "1", unit = "hours", side = "before", alarm = false) => `<div class="alertLine" data-line>${box(many, "0", `inputmode="numeric" aria-label="How many"`)}${list(["minutes", "hours", "days", "weeks", "months"], unit, "Minutes, hours, days, weeks, or months")}${list(["before", "after"], side, "Before or after it starts")}${iconBtn("close", "Take off this alert", "dropLine")}${toggle("Alarm: it rings until it's stopped", alarm)}</div>`;
ACTIONS.dropLine = (button) => button.closest("[data-line]").remove();
const LINES = { alert: () => alertLine(), food: () => foodLine(), title: () => searchLine(), remind: () => remindLine("The day before"), wave: () => waveLine("", "s4") };
// (A line goes at the end of the list above the button, or just before the button when there's no list)
ACTIONS.addLine = (button, kind) => {
  const above = button.previousElementSibling;
  if (above?.matches("ul")) above.insertAdjacentHTML("beforeend", LINES[kind]());
  else button.insertAdjacentHTML("beforebegin", LINES[kind]());
  const line = above?.matches("ul") ? above.lastElementChild : button.previousElementSibling;
  dress(line);
  $("input", line)?.focus();
};
const shareWith = (people = []) => `<div class="field"><span class="label">Share with ${ask("They get an invitation in their Calendar Fractals list, and its alerts once they join. They can't change it.")}</span><div class="withButton">${PEOPLE}${box("", "A username or an email", `aria-label="Share with" list="people"`)}${btn("Share", "say|Invited. Preview only: nothing was sent")}</div>${people.length ? rows(people.map(([name, about]) => row({ lead: icon("user", 18), name, about, side: btn("Remove", `sureTo|Remove ${name}?|It comes off their calendar.|Remove|Stopped sharing with ${name}`, "small") }))) : ""}</div>`;
ACTIONS.sureTo = (button, title, words, yes, done) => showWindow("sure", title, words, yes, done);

/* ===============================
 *  NEW ENTRY
 * =============================== */
const PRISMS = [["Coffee", -4.5], ["Gas", -38], ["Lunch", -14], ["Groceries", ""]];
const SHARDS = [["Morning Shift", "8:00 AM"], ["Gym", "6:00 PM"], ["Pick Up Kids", "3:00 PM"]];
const fillers = (name, page, all) => `<div class="fillers" role="group" aria-label="${name}"><span class="hint">${name}</span>${all.map(([title, extra]) => `<button type="button" class="filler" data-do="fill|${title}|${extra}">${title}${typeof extra === "number" ? ` <b>${money(extra)}</b>` : ""}</button>`).join("")}${iconBtn("plus", `Keep what's filled in as one of your ${name}`, `open|prism|${name === "Shards" ? "Shard" : "Prism"}`)}${iconBtn("pencil", `Change your ${name}`, `go|${page}`)}</div>`;
ACTIONS.fill = (button, title, extra) => {
  const form = button.closest(".form");
  $("[data-title]", form).value = title;
  if (/^-?\d/.test(extra) && $("[data-money]", form)) $("[data-money]", form).value = Math.abs(+extra).toFixed(2);
  if (/M$/.test(extra) && $(".timeBox", form)) $(".timeBox", form).textContent = extra;
  $("[data-title]", form).dispatchEvent(new Event("input", { bubbles: true }));
};

const foodLine = (many = "", unit = "each", food = "") => `<div class="foodLine" data-line>${box(many, "1", `inputmode="decimal" aria-label="How much"`)}${list(["each", "oz", "lbs", "cups", "cans", "gallons"], unit, "Unit")}${box(food, "Rice", `aria-label="Food" list="foods"`)}${iconBtn("close", "Take off this food", "dropLine")}</div>`;
const foodsList = `<datalist id="foods">${FOODS.map(([food]) => `<option value="${food}"></option>`).join("")}</datalist>`;

// A calendar entry's form
function eventFields(event = {}, n = TODAY_AT, isNew = true) {
  const allDay = !!event.title && event.from === undefined;
  const date = dateText(dateAt(n));
  return `${titleBox(event.title || "", "Title", "Dentist")}
    ${field("Calendar Fractal", list(Object.values(CALENDARS).filter((one) => !one.linked && !one.fixed && one.name !== "Shared With You").map((one) => one.name), event.on ? CALENDARS[event.on].name : "My Calendar"))}
    ${toggle("All day", allDay, "", "allDay")}
    <div class="two stacks">${group("Starts", `<div class="whenRow">${dateBox(date, "Start day")}<div data-when="allDay=off">${timeBox(HOURS(event.from ?? 9), "Start time")}</div></div>`)}${group("Ends", `<div class="whenRow">${dateBox(date, "End day")}<div data-when="allDay=off">${timeBox(HOURS(event.to ?? 10), "End time")}</div></div>`)}</div>
    ${isNew ? moreDays() : ""}
    <div class="two"><div data-when="allDay=off">${field("Travel time", list(["None", "15 minutes", "30 minutes", "45 minutes", "1 hour", "1.5 hours", "2 hours"], { 0.5: "30 minutes", 0.75: "45 minutes" }[event.travel] || "None"))}</div>${field("Location", box(event.place || "", "123 Main Street"))}</div>
    ${event.place ? `<div class="buttons">${btn(`${icon("pin", 17)}Open In Maps`, "say|This opens your maps app. The preview stays here", "small")}</div>` : ""}
    ${isNew ? repeatFields() : event.often ? group("Change or delete", choice("which", ["Just this day", "Every time"])) + hint(`Repeats ${event.often}. A day of its own says what was moved or deleted there.`) : ""}
    <div class="field"><span class="label">Alerts</span>${event.title ? alertLine("1", "hours", "before", !!event.alarm) : ""}${btn(`${icon("plus", 16)}Add An Alert`, "addLine|alert", "small")}</div>
    ${shareWith(event.title === "Hike" ? [["Alex", "Joined"], ["Jordan", "Invited, hasn't joined yet"]] : [])}`;
}
// A meal's form
function mealFields(meal = {}, n = TODAY_AT, isNew = true) {
  const recipe = RECIPES.find((one) => one.title === meal.title);
  return `${field("Start from a recipe", list(["None", ...RECIPES.map((one) => one.title)], recipe ? recipe.title : "None", "", "recipe"))}
    ${titleBox(meal.title || "", "Title", "Tacos")}
    <div class="two">${field("Day", dateBox(dateText(dateAt(n)), "Day"))}${field("Times the recipe", box(String(meal.times || 1), "1", `inputmode="decimal"`))}</div>
    ${isNew ? moreDays() : ""}
    <div class="field"><span class="label">Foods ${ask("What it uses comes out of the Pantry once its day passes. A food the Pantry is short for goes on the Shopping list.")}</span>${foodsList}${(recipe ? recipe.foods : []).map((food) => { const [, many, unit, name] = /^([\d.]+) (oz|lbs?|cups?|cans?|gallons?)? ?(.*)$/.exec(food) || [0, "", "", food]; return foodLine(many, unit ? { lb: "lbs", cup: "cups", can: "cans", gallon: "gallons" }[unit] || unit : "each", name); }).join("") || foodLine()}${btn(`${icon("plus", 16)}Add A Food`, "addLine|food", "small")}</div>
    ${isNew ? repeatFields() : meal.often ? hint(`Repeats ${meal.often}. What's changed here is for this day alone.`) : ""}`;
}
// A list item's form
function itemFields(item = {}, isNew = true) {
  return `${titleBox(item.title || "", "Item", "Milk")}
    ${field("List", `<select class="box">${Object.entries(LISTS).map(([name, lists]) => `<optgroup label="${name}">${Object.keys(lists).map((one) => `<option ${one === item.list ? "selected" : ""}>${one}</option>`).join("")}</optgroup>`).join("")}</select>`)}
    <div class="two">${field("Day (if it has one)", dateBox(item.on ? day(item.on) : "", "Day"))}${group("At", timeBox("", "Time"))}</div>
    ${repeatFields(item.often || "")}
    ${remindFields(item.bell ? "On the day" : "")}
    ${toggle("Show it on the calendar", !!item.on, "On its day, in the Lists' own color")}`;
}

const KINDS = ["Budget Entry", "Calendar Entry", "Meal", "List Item"];
// New Entry's window: the kind at the top, and that kind's form under it
function newEntryBody(kind, n, title = "") {
  const forms = {
    "Budget Entry": () => `${fillers("Prisms", "quick-budget", PRISMS)}${titleBox(title)}
      <div class="already" hidden></div>
      ${amountField()}
      ${field("Date", dateBox(dateText(dateAt(n)), "Date"))}
      ${moreDays()}
      ${typeFields({ picked: "Auto", auto: true })}
      ${placeholderFields()}${remindFields()}${waveField()}
      ${buttons(btn("Add Entry", "addEntry", "main"), btn("Add To Recurring", "toRecurring"), btn("Cancel", "close", "plain"))}${noteFields()}`,
    "Calendar Entry": () => `${fillers("Shards", "quick-calendar", SHARDS)}${eventFields({}, n)}
      ${buttons(btn("Add Entry", "addEntry", "main"), btn("Add To Recurring", "toRecurring"), btn("Cancel", "close", "plain"))}${noteFields()}`,
    Meal: () => `${mealFields({}, n)}
      ${buttons(btn("Add Meal", "addEntry", "main"), btn("Add To Recurring", "toRecurring"), btn("Cancel", "close", "plain"))}${noteFields()}`,
    "List Item": () => `${itemFields()}
      ${buttons(btn("Add Item", "addEntry", "main"), btn("Add And Start Another", "addAnother"), btn("Cancel", "close", "plain"))}${noteFields()}`
  };
  return `${choice("kind", KINDS, kind, "What to add")}<div class="stack" data-form="${kind}" data-n="${n}">${titlesList}${forms[kind]()}</div>`;
}
WINDOWS.newEntry = (kind, n) => ({ title: "New Entry", body: newEntryBody(KINDS.includes(kind) ? kind : KINDS[0], +n) });

document.addEventListener("chosen", (event) => {
  if (event.target.dataset.name !== "kind") return;
  const holder = event.target.closest(".windowBody");
  const form = $("[data-form]", holder);
  const typed = readDate($("[data-date]", form)?.value);
  const title = $("[data-title]", form).value;
  holder.innerHTML = newEntryBody(event.detail, typed ? atDate(typed) : +form.dataset.n, title);
  dress(holder);
  $("[data-title]", holder).value = title;
  $("[data-name=kind] [aria-checked=true]", holder).focus();
});
const typedTitle = (button) => {
  const input = $("[data-title]", button.closest(".form"));
  if (input.value.trim()) return input.value.trim();
  input.focus();
  say("Type a title first");
  return "";
};
ACTIONS.addEntry = (button) => {
  const title = typedTitle(button);
  if (!title) return;
  const more = state.moreDays.length;
  state.moreDays = [];
  ACTIONS.save(button, `Added ${title}${more ? ` on ${more + 1} days` : ""}`);
};
ACTIONS.addAnother = (button) => {
  const title = typedTitle(button);
  if (!title) return;
  changed(`Added ${title}`);
  $("[data-title]", button.closest(".form")).value = "";
  $("[data-title]", button.closest(".form")).focus();
};
ACTIONS.toRecurring = (button) => {
  const title = $("[data-title]", button.closest(".form")).value;
  closeAll(() => { go("recurring"); showWindow("recurring", "new", title); });
};
// A title that's already on that day asks what to do with it, like the working form
document.addEventListener("input", (event) => {
  const form = event.target.closest?.("[data-form='Budget Entry']");
  if (!form || !event.target.matches("[data-title], [data-date]")) return;
  const date = readDate($("[data-date]", form).value);
  const found = date && (ENTRIES[place(atDate(date))] || []).find((entry) => entry.title.toLowerCase() === $("[data-title]", form).value.trim().toLowerCase());
  const holder = $(".already", form);
  holder.hidden = !found;
  if (found) holder.innerHTML = `<p>${mark(kindOf(found), 16)} <b>${money(found.amount)} ${esc(found.title)}</b> is already on that day.</p>${choice("already", ["Add to it", "Set to this"])}`;
});
// Enter in a window's box is its main button
document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target.matches?.("dialog input.box")) return;
  event.preventDefault();
  $(".btn.main", event.target.closest("dialog"))?.click();
});

/* ===============================
 *  AN ENTRY'S OPTIONS
 * =============================== */
// A day's things in the order they show, for ‹ and ›
const thingsOn = (n) => [...entriesAt(n).map((_, i) => ["entry", n, i]), ...mealsAt(n).map((_, i) => ["meal", n, i]), ...eventsAt(n).map((_, i) => ["event", n, i])];
const stepTools = (kind, n, i) => `${iconBtn("left", "The one before", `stepThing|-1|${kind}|${n}|${i}`)}${iconBtn("right", "The next one", `stepThing|1|${kind}|${n}|${i}`)}`;
ACTIONS.stepThing = (button, step, kind, n, i) => {
  let at = +n;
  let things = thingsOn(at);
  let spot = things.findIndex((one) => one[0] === kind && one[2] === +i) + +step;
  for (let tries = 0; (spot < 0 || spot >= things.length) && tries < 40; tries += 1) {
    at += +step;
    things = thingsOn(at);
    spot = +step > 0 ? 0 : things.length - 1;
  }
  if (!things[spot]) return;
  const [next, day2, which] = things[spot];
  closeAllBut(() => {
    if (state.page === "home" && at !== +n && !cal.asList) showDay(at, { focus: false });
    showWindow(next, day2, which);
  });
};
const passed = (n) => n < TODAY_AT;

WINDOWS.entry = (n, i) => {
  const entry = (ENTRIES[place(+n)] || [])[i];
  const date = dateAt(+n);
  const type = { hidden: "Hidden", transfer: "Transfer" }[entry.type] || "Regular";
  const facts = [typeWords(entry), longDate(date), entry.often ? `repeats ${entry.often}` : "", entry.from ? `from ${entry.from}` : ""].filter(Boolean).join(", ");
  return {
    title: esc(entry.title),
    tools: stepTools("entry", n, i),
    body: `<div class="wholeEntry">${mark(kindOf(entry), 26)}<div><b class="bigAmount ${toneFor(entry)}">${money(entry.amount)}</b><p class="hint">${facts}</p></div></div>
      ${entry.note ? `<p class="itsNote">${icon("note", 18)}${esc(entry.note)}</p>` : ""}
      ${passed(+n) ? hint("This day has passed, and nothing was typed from the bank since, so a change here changes In Bank from this day on.") : ""}
      ${entry.often ? hint("What's changed here is for this day alone. Go To Recurring changes every day.") : ""}
      <div class="stack">${titlesList}${titleBox(entry.title)}
      ${typeFields({ picked: type, account: entry.account || "None" })}
      ${group("Change the amount", choice("how", ["Set to", "Add to it"]))}
      ${amountField(entry.amount)}
      ${field("Move to", dateBox(dateText(date), "Move to"))}
      ${passed(+n) ? "" : placeholderFields(!!entry.placeholder) + remindFields(entry.bell ? entry.bell.replace("a week", "A week") : "")}
      ${waveField()}
      ${buttons(btn("Save", `save|Changed ${esc(entry.title)}`, "main"), entry.often ? btn("Go To Recurring", "go|recurring/money") : "", entry.from ? btn("Go To The Spreadsheet", "go|budgets/spreadsheets") : "", btn("Copy", `open|moveTo|Copy|${esc(entry.title)}|${n}`), btn("Delete", `open|sure|Delete ${esc(entry.title)}?|${money(entry.amount)} on ${shortDate(date)}. Undo can bring it back.|Delete|Deleted ${esc(entry.title)}`, "no"), btn("Cancel", "close", "plain"))}${noteFields(entry.note || "")}</div>`
  };
};
WINDOWS.event = (n, i) => {
  const event = eventsAt(+n)[i];
  const on = CALENDARS[event.on];
  const when = event.from === undefined ? "All day" : `${HOURS(event.from)} to ${HOURS(event.to)}`;
  const tools = stepTools("event", n, i);
  const facts = `<div class="wholeEntry"><span class="${on.ink}">${mark("event", 26)}</span><div><b class="bigAmount">${when}</b><p class="hint">${longDate(dateAt(+n))}, ${on.name}${event.often ? `, repeats ${event.often}` : ""}</p></div></div>`;
  if (on.fixed || on.linked || event.whose) {
    const why = on.fixed ? "Holidays comes with every budget, so its entries can't be changed. Its color can." : on.linked ? "This comes from a linked calendar, so it's changed there." : `${event.whose} shared this with you. Only ${event.whose} can change it.`;
    return { title: esc(event.title), tools, body: `${facts}${event.place ? `<p>${icon("pin", 17)} ${esc(event.place)}</p>` : ""}${hint(why)}${buttons(event.place ? btn("Open In Maps", "say|This opens your maps app. The preview stays here") : "", event.whose ? btn("Remove From My Calendar", `save|Took ${esc(event.title)} off your calendar`, "no") : "", on.fixed || on.linked ? btn("Edit The Calendar", `open|fractal|${event.on}`) : "", btn("Close", "close", "plain"))}` };
  }
  return { title: esc(event.title), tools, body: `${facts}<div class="stack">${titlesList}${eventFields(event, +n, false)}
    ${buttons(btn("Save", `save|Changed ${esc(event.title)}`, "main"), event.often ? btn("Go To Recurring", "go|recurring/calendar") : "", btn("Copy", `open|moveTo|Copy|${esc(event.title)}|${n}`), btn("Delete", `open|sure|Delete ${esc(event.title)}?|${event.often ? "Just this day. The other days stay." : "Undo can bring it back."}|Delete|Deleted ${esc(event.title)}`, "no"), btn("Cancel", "close", "plain"))}${noteFields()}</div>` };
};
WINDOWS.meal = (n, i) => {
  const meal = (MEALS[place(+n)] || [])[i];
  return { title: esc(meal.title), tools: stepTools("meal", n, i), body: `<div class="wholeEntry">${mark(meal.short ? "short" : "meal", 26)}<div><b class="bigAmount">${longDate(dateAt(+n))}</b><p class="hint">${meal.short ? `The Pantry is short: ${meal.short}. They're on the Shopping list.` : "The Pantry has everything for it."}</p></div></div>
    <div class="stack">${titlesList}${mealFields(meal, +n, false)}
    ${buttons(btn("Save", `save|Changed ${esc(meal.title)}`, "main"), meal.often ? btn("Go To Recurring", "go|recurring/meals") : "", btn("Copy", `open|moveTo|Copy|${esc(meal.title)}|${n}`), btn("Delete", `open|sure|Delete ${esc(meal.title)}?|Undo can bring it back.|Delete|Deleted ${esc(meal.title)}`, "no"), btn("Cancel", "close", "plain"))}${noteFields()}</div>` };
};
document.addEventListener("change", (event) => {
  if (event.target.dataset?.name !== "recipe") return;
  const form = event.target.closest(".stack");
  $("[data-title]", form).value = event.target.value === "None" ? "" : event.target.value;
});
WINDOWS.moveTo = (what, title, n) => ({ title: `${what} ${title}`, body: `${field(what === "Move" ? "Move to" : "Copy to", dateBox(dateText(dateAt(+n)), "Day"))}${hint(what === "Move" ? "One with the same title there is added together with it." : "The copy happens once, on that day.")}${buttons(btn(what, `saveAll|${what === "Move" ? "Moved" : "Copied"} ${title}`, "main"), btn("Cancel", "close", "plain"))}` });
ACTIONS.saveAll = (button, words) => closeAll(() => changed(words));

WINDOWS.quickMenu = (kind, n, i) => {
  const thing = { money: ENTRIES[place(+n)], meal: MEALS[place(+n)], event: eventsAt(+n) }[kind][i];
  const window = kind === "money" ? "entry" : kind;
  const fixed = kind === "event" && (CALENDARS[thing.on].fixed || CALENDARS[thing.on].linked || thing.whose);
  const menuRow = (name, face, action) => row({ lead: icon(face, 20), name, action });
  return { title: esc(thing.title), body: fixed ? `${hint("This one can't be changed from here.")}${rows(menuRow("Open", "eye", `swap|${window}|${n}|${i}`))}` : rows(menuRow("Edit", "pencil", `swap|${window}|${n}|${i}`), menuRow("Move", "right", `swap|moveTo|Move|${esc(thing.title)}|${n}`), menuRow("Copy", "copy", `swap|moveTo|Copy|${esc(thing.title)}|${n}`), menuRow("Delete", "trash", `swap|sure|Delete ${esc(thing.title)}?|${thing.often ? "Just this day. The other days stay." : "Undo can bring it back."}|Delete|Deleted ${esc(thing.title)}`), thing.often ? menuRow("Go To Recurring", "repeat", `go|recurring/${{ money: "money", event: "calendar", meal: "meals" }[kind]}`) : "") };
};
// One window in another's place
ACTIONS.swap = (button, name, ...words) => closeAllBut(() => showWindow(name, ...words));

WINDOWS.setBank = (n) => ({ title: `${cal.holds} On ${shortDate(dateAt(+n))}`, body: `<p>What does ${cal.holds === "In Bank" ? "the bank" : `your ${cal.holds} account`} say at the end of ${longDate(dateAt(+n))}?</p>
  ${group("Balance", `<div class="amountRow">${choice("sign", ["Positive", "Negative"], holdsAt(+n) < 0 ? "Negative" : "Positive", "Above or below zero")}${moneyBox(Math.abs(holdsAt(+n)).toFixed(2), "Balance")}</div>`)}
  ${hint(cal.holds === "In Bank" ? "The difference goes on that day as an entry titled Catchup, for whatever slipped by. The days after it follow." : "The difference goes on that day as a Hidden entry titled Catchup, so the account matches.")}
  ${buttons(btn("Save", `save|Typed what the bank says for ${shortDate(dateAt(+n))}`, "main"), btn("Cancel", "close", "plain"))}` });

/* ===============================
 *  HOLDING THINGS DOWN (an iPhone has no event for it, so it's timed here)
 * =============================== */
let holding = 0;   // The timer while something's held
let heldNow = false; // It opened its menu: the click that comes with letting go does nothing
const HOLDS_NOT = "button:not([data-entry]), a, input, select, textarea, summary, [role=img], .calGrid";

// The window for what's held down or right-clicked: an entry's menu, or a card's link to share
function openHeld(target) {
  if (open.length && !target.closest("dialog [data-entry]")) return false;
  const entry = target.closest("[data-entry]");
  if (entry) return !!showWindow("quickMenu", ...entry.dataset.entry.split("|"));
  const card = target.closest("[data-card]");
  if (!card || target.closest(HOLDS_NOT)) return false;
  return !!showWindow("share", card.id || "calendar", card.dataset.card);
}
document.addEventListener("touchstart", (event) => {
  heldNow = false;
  clearTimeout(holding);
  if (event.touches.length !== 1) return;
  const { target } = event;
  holding = setTimeout(() => { heldNow = openHeld(target); }, 550); // (About as long as a phone's own hold)
}, { passive: true });
for (const name of ["touchmove", "touchend", "touchcancel", "scroll"]) document.addEventListener(name, () => clearTimeout(holding), { passive: true });
document.addEventListener("click", (event) => {
  if (!heldNow) return;
  heldNow = false;
  event.preventDefault();
  event.stopPropagation();
}, true);
document.addEventListener("contextmenu", (event) => {
  if (!event.target.closest) return;
  if (event.target.closest(".calGrid .day")) return event.preventDefault();
  clearTimeout(holding);
  if (heldNow || openHeld(event.target)) event.preventDefault();
});
WINDOWS.share = (id, name) => {
  const address = `${location.origin}/testing/#/${state.page}/${id}`;
  return { title: `Share ${name}`, body: `<p>This link opens ${esc(name)} for anyone signed in to their own budget. It never shows yours.</p>${field("Link", box(address, "", "readonly"))}${buttons(btn(`${icon("copy", 17)}Copy`, `copy|${address}`, "main"), btn("Close", "close", "plain"))}` };
};
ACTIONS.copy = (button, words) => navigator.clipboard.writeText(words).then(() => say("Copied"), () => say("This browser didn't allow copying"));

/* ===============================
 *  VIEW: WHAT THE CALENDAR SHOWS
 * =============================== */
WINDOWS.view = () => {
  const groups = [...new Set(Object.values(CALENDARS).map((one) => one.group))];
  const fractals = groups.map((name) => `<li class="rowSection">${name}</li>${Object.entries(CALENDARS).filter(([, one]) => one.group === name).map(([key, one]) => `<li class="row"><div class="rowMain">${tick(`<span class="${one.ink}">${mark("event", 15)}</span> ${one.name}`, one.shown, `showCalendar|${key}`)}</div><span class="rowSide">${btn("Edit", `open|fractal|${key}`, "small")}</span></li>`).join("")}`).join("");
  return { title: "View", body: `
    ${group("On the calendar", checks("view"))}
    ${group("Zoom", choice("zoom", [["0", "All out"], ["1", "Closer"], ["2", "Closest"]], String(cal.zoom)), "Closer shows every line of every day. Holding a day down with the mouse, then sliding, reads each day without zooming. On a phone, pinch.")}
    ${toggle("List Mode", cal.asList, "The same days, as one list", "", "listMode")}
    ${field("In Bank shows", list(["In Bank (Default)", "Savings", "Cash", "Visa"], cal.holds === "In Bank" ? "In Bank (Default)" : cal.holds, "", "holds"), "Your budget's own account, or one of your Equity accounts")}
    <div class="field"><span class="label">Calendar Fractals ${ask("Your calendars. Checked ones show on this device.")}</span>
      <div class="invite"><p><b>Alex</b> shared <b>Soccer Practice</b> with you, ${longDate(addDays(TODAY, 3))} at 5:00 PM</p>${buttons(btn("Join", "answered|Joined Soccer Practice", "main small"), btn("Decline", "answered|Declined Soccer Practice", "small"))}</div>
      <ul class="rows">${fractals}</ul>${buttons(btn(`${icon("plus", 16)}New Calendar Fractal`, "open|fractal|new"), btn("Manage", "go|budgets/fractals"))}</div>
    <details class="keyBox"><summary>What The Marks Mean ${icon("down", 16)}</summary>${marksKey()}</details>` };
};
ACTIONS.answered = (button, words) => { button.closest(".invite").remove(); changed(words); };
// What each mark means, each beside what it looks like
const marksKey = () => {
  const marks = [[["cost", "gain"], "Regular: a cost, or a gain"], [["transferOut", "transferIn"], "Transfer, between your own accounts: out of In Bank, or into it"], [["hiddenDown", "hiddenUp"], "Hidden: a cost or a gain that leaves In Bank alone"],
    [["event"], "A calendar entry, in its calendar's color"], [["meal"], "A meal"], [["short"], "A meal the Pantry is short for"], [["bank"], "In Bank at the end of the day (zoomed in)"], [["costs", "gains"], "The day's costs and gains added up (zoomed in)"], [["transfersOut", "transfersIn"], "The day's transfers added up (zoomed in)"]];
  const days = [["dayKey keyToday", "<b>9</b>", "Today, in the theme's color"], ["dayKey bell", mark("bell", 15), "A reminder, until you've seen it"], ["dayKey below", "", "The day ends below $0"], ["dayKey shortMeal", "", "The Pantry is short for a meal"], ["dayKey unsure", "", "A placeholder: expected, not known yet"], ["waterKey", "", "In Bank: higher when there's more, next to the few weeks around it"]];
  return `<dl class="key">${marks.map(([kinds, words]) => `<div><dt>${kinds.map((kind) => mark(kind, 17)).join("")}</dt><dd>${words}</dd></div>`).join("")}<div><dt>${mark("cost", 13)}<span class="howMany tone-cost">2</span></dt><dd>The little number is how many</dd></div>${days.map(([look, inside, words]) => `<div><dt><span class="${look}">${inside}</span></dt><dd>${words}</dd></div>`).join("")}</dl>`;
};

/* ===============================
 *  LOWEST, AND LOOKING AHEAD
 * =============================== */
const AHEAD = { "1 month": [54, "$118.20", 63, "$1310.20"], "2 months": [82, "$64.75", 94, "$905.70"], "3 months": [82, "$64.75", 124, "$1488.10"], "6 months": [171, "-$22.60", 215, "$760.35"], "1 year": [171, "-$22.60", 400, "$1932.90"] };
const aheadDays = () => cal.ahead[0] * { Days: 1, Weeks: 7, Months: 30.4 }[cal.ahead[1]];
// (The nearest example that reaches as far as what's picked)
const aheadStats = () => {
  const [lowDay, low, , last] = Object.values(AHEAD).find(([, , lastDay]) => lastDay >= aheadDays()) || AHEAD["1 year"];
  return stats(stat(`Lowest, on ${shortDate(addDays(SUNDAY, lowDay))}`, low, "", low.startsWith("-") ? "tone-below" : ""), stat(`On the last day, ${shortDate(addDays(TODAY, Math.round(aheadDays())))}`, last));
};
WINDOWS.lowest = () => ({ title: "Lowest In Bank", wide: true, body: `
  <div class="columns"><div class="stack"><h3>On the five weeks showing</h3>${stats(stat(`Between ${shortDate(TODAY)} and ${shortDate(dateAt(34))}`, money(IN_BANK[LOWEST_PLACE]), `On ${longDate(dateAt(LOWEST_PLACE + SLIDE))}`, "tone-below"))}${buttons(btn("Go To That Day", "goLowest", "main"), btn("More From Bob", "go|bob"))}</div>
  <div class="stack"><h3>After them</h3>${group("Look ahead", `<div class="everyRow"><span>The next</span>${box(String(cal.ahead[0]), "2", `inputmode="numeric" aria-label="How far to look ahead" id="aheadMany"`)}${list(["Days", "Weeks", "Months"], cal.ahead[1], "Days, weeks, or months", "ahead")}</div>`)}<div id="aheadStats">${aheadStats()}</div></div></div>
  ${graph("In Bank ahead", [{ name: "In Bank", points: GRAPH.bankAhead }], { first: 0, last: 90 })}
  ${field("Shows", list(["In Bank (Default)", "Savings", "Cash", "Visa"], cal.holds === "In Bank" ? "In Bank (Default)" : cal.holds, "", "holds"))}${hint("Lowest counts from today on: what's on the calendar, what's dated after it, everything that repeats, and connected spreadsheets.")}` });
ACTIONS.goLowest = () => closeAll(() => { if (state.page !== "home") go("home"); showDay(LOWEST_PLACE + SLIDE); });
document.addEventListener("change", (event) => {
  if (event.target.dataset?.name !== "ahead" && event.target.id !== "aheadMany") return;
  cal.ahead = [Math.max(1, Math.min(999, parseInt($("#aheadMany").value, 10) || 1)), $("[data-name=ahead]").value];
  $("#aheadStats").innerHTML = aheadStats();
});

/* ===============================
 *  SEARCH
 * =============================== */
const searchLine = (title = "") => `<div class="searchLine" data-line>${box(title, "Title, like rent", `aria-label="Title" data-search`)}${choice("find", ["All", "Costs", "Gains", "Tracker"], "All", "What this title finds")}${toggle("Exact", false)}${iconBtn("close", "Take off this title", "dropLine")}</div>`;
WINDOWS.search = () => ({ title: "Search", wide: true, body: `
  ${group("Look through", choice("where", ["The budget", "Both", "The calendar"], "Both"))}
  <div class="field"><span class="label">Titles ${ask("<b>All</b> finds every entry with that title, <b>Costs</b> and <b>Gains</b> only those, and <b>Tracker</b> what one of your tracker's rows counts. <b>Exact</b> finds only that whole title. Left blank, it finds everything.")}</span>${searchLine()}${btn(`${icon("plus", 16)}Add Title`, "addLine|title", "small")}</div>
  <div class="two">${field("From", dateBox("", "From"))}${field("To", dateBox("", "To"))}</div>${hint("Left blank, it's from the start to a month after today, with what's planned until then.")}
  <details class="keyBox"><summary>More Filters ${icon("down", 16)}</summary><div class="two">${field("Refraction Type", list(["Any", "Regular", "Hidden", "Transfer"]))}${field("Equity account", list(["Any", "None", ...ACCOUNT_NAMES]))}${group("From time", timeBox("", "From time"))}${group("To time", timeBox("", "To time"))}</div></details>
  ${buttons(btn("Search", "runSearch", "main"))}
  <div id="found" aria-live="polite"></div>` });
ACTIONS.runSearch = (button) => {
  const words = $$("[data-search]", button.closest("dialog")).map((input) => input.value.trim().toLowerCase()).filter(Boolean);
  const all = Object.entries(ENTRIES).flatMap(([n, entries]) => entries.map((entry, i) => ({ n: +n + SLIDE, i, entry }))).filter(({ entry }) => !words.length || words.some((word) => entry.title.toLowerCase().includes(word))).reverse();
  const menuRow = ({ n, i, entry }) => `<li class="row"><button type="button" class="tick" role="checkbox" aria-checked="${entry.type !== "transfer"}" aria-label="Count ${esc(entry.title)}" data-amount="${entry.amount}" data-do="flip|addFound"><span class="tickBox" aria-hidden="true">${icon("check", 16)}</span></button><button type="button" class="rowMain" data-entry="money|${n}|${i}" data-do="open|entry|${n}|${i}"><span class="rowLead">${mark(kindOf(entry), 18)}</span><span class="rowWords"><span class="rowName">${esc(entry.title)}</span><span class="rowAbout">${DAY_NAMES[dateAt(n).getDay()].slice(0, 3)} ${dateText(dateAt(n))}</span></span><span class="rowRight ${toneFor(entry)}">${money(entry.amount)}</span></button></li>`;
  const ahead = all.filter(({ n }) => n > TODAY_AT), before = all.filter(({ n }) => n <= TODAY_AT);
  $("#found").innerHTML = all.length ? `<div class="foundTotal"><span>${all.length} found</span><b id="foundTotal"></b></div>${tick("Check all", false, "checkFound")}${ahead.length ? `<h3>Coming Up</h3><ul class="rows">${ahead.map(menuRow).join("")}</ul>` : ""}${before.length ? `<h3>Today And Before</h3><ul class="rows">${before.map(menuRow).join("")}</ul>` : ""}${buttons(btn("Go To Equity", "open|equityOn"), ask("Every account's balance on the search's last day."))}` : `<p class="empty">Nothing in these five weeks has that title. Try Groceries, or leave it blank.</p>`;
  if (all.length) ACTIONS.addFound();
};
ACTIONS.checkFound = (button) => {
  for (const one of $$("#found [data-amount]")) one.setAttribute("aria-checked", button.getAttribute("aria-checked"));
  ACTIONS.addFound();
};
ACTIONS.addFound = () => {
  const total = $$("#found [data-amount][aria-checked=true]").reduce((sum, one) => sum + +one.dataset.amount, 0);
  $("#foundTotal").textContent = `Checked: ${money(total)}`;
};

/* ===============================
 *  CHANGES, BUDGETS, AND THIS PREVIEW
 * =============================== */
WINDOWS.changes = () => {
  const fresh = LOGS.filter((one) => one.fresh);
  return { title: "Changes", body: `
    ${buttons(`<button type="button" class="btn" data-do="undo" ${state.mine.length ? "" : `aria-disabled="true"`}>${icon("undo", 18)}Undo</button>`, `<button type="button" class="btn" data-do="redo" ${state.undone.length ? "" : `aria-disabled="true"`}>${icon("redo", 18)}Redo</button>`)}
    ${hint(state.mine.length ? `Undo takes back: ${esc(state.mine[state.mine.length - 1])}` : "Nothing of yours to undo yet. On a computer, Ctrl+Z and Ctrl+Y do the same.")}
    ${state.mine.length ? `<h3>Yours, This Visit</h3>${rows([...state.mine].reverse().map((words) => row({ lead: icon("check", 18), name: esc(words), about: "Just now, this device" })))}` : ""}
    <h3>From Your Other Devices ${state.theirs ? `(${state.theirs} new)` : ""}</h3>
    ${rows(fresh.map((one) => row({ lead: mark(one.kind, 18), name: esc(one.details), about: `${one.when}, ${one.by}` })))}
    ${buttons(btn("Open Change Logs", "go|logs", "main"), state.theirs ? btn("Mark As Seen", "sawChanges") : "")}` };
};
ACTIONS.sawChanges = () => { state.theirs = 0; afterUndo("Seen on this device"); };

const BUDGETS = [["My Budget", "Yours"], ["The Shop", "Yours, with Business Mode on"], ["Household", "Alex shares it with you"]];
WINDOWS.budgets = () => ({ title: "Your Budgets", body: `
  ${rows(BUDGETS.map(([name, about]) => row({ lead: icon(name === state.budget ? "check" : "folder", 20), name, about: name === state.budget ? `${about}. Open now` : about, action: `pickBudget|${name}` })))}
  <div class="invite"><p><b>Jordan</b> invited you to <b>Lake Trip</b></p>${buttons(btn("Join", "answered|Joined Lake Trip", "main small"), btn("Decline", "answered|Declined Lake Trip", "small"))}</div>
  ${buttons(btn(`${icon("plus", 16)}New Budget`, "open|newBudget"), btn("Manage", "go|budgets/budgets"))}` });
ACTIONS.pickBudget = (button, name) => closeAll(() => {
  state.budget = name;
  drawPage({ keepScroll: true });
  say(`Opened ${name}. The preview's examples are the same in each`);
});
WINDOWS.newBudget = () => ({ title: "New Budget", body: `${field("Name", box("", "Lake Trip", `maxlength="40"`))}${toggle("Business Mode", false, "Adds the Business page and three refraction types for owners and assets")}${hint("It starts at $0.00, with the Welcome card to set it up.")}${buttons(btn("Make It", "newBudget", "main"), btn("Cancel", "close", "plain"))}` });
ACTIONS.newBudget = () => closeAll(() => { state.start = true; changed("Made a budget"); go("home"); });

WINDOWS.about = () => ({ title: "About This Preview", body: `
  <p>This is the site's new look with made-up examples. Every button works, but nothing here is worked out, saved, or sent, and your own budget isn't touched.</p>
  <h3>Where Things Went</h3>
  <ul class="plainList"><li><b>The month</b> opens a calendar to go to any day. <b>Today</b>, ‹, and › are beside it.</li><li><b>The counter</b> (${icon("undo", 15)}) has Undo, Redo, and what your other devices changed.</li><li><b>View</b> has the calendar's checks, Calendar Fractals, what In Bank shows, zoom, List Mode, and what each mark means.</li><li><b>Lowest</b> opens the lowest In Bank and Look Ahead.</li><li><b>+</b> in the dock adds a budget entry, a calendar entry, a meal, or a list item.</li><li><b>Menu</b> has the quick pages for your home screen, and Logout.</li></ul>
  <h3>Things You'd Only See Sometimes</h3>
  ${rows([["The Welcome card", "A new budget's first steps", "demo|start"], ["Entries waiting to be added", "From another device's icon", "demo|waiting"], ["Bob's warning", "Over the calendar", "demo|warned"], ["An alarm ringing", "A calendar entry's alert with Alarm on", "swap|alarm"], ["Signing out soon", "After 14 idle minutes", "swap|idle"], ["A change that isn't saved yet", "When the connection drops", "demo|offline"], ["A page still loading", "", "demo|loading"], ["A page that isn't found", "", "go|missing"], ["The front page", "What someone signed out sees", "go|front"]].map(([name, about, action]) => row({ name, about, action })))}
  ${buttons(`<a class="btn main" href="/menu/">Leave Testing</a>`, btn("Stay", "close", "plain"))}` });
ACTIONS.demo = (button, what) => closeAll(() => {
  if (what === "offline") return say("You're offline. Groceries isn't saved yet: it's sent as soon as the connection is back");
  if (what === "start") state.start = true;
  if (what === "waiting") state.waiting = true;
  if (what === "warned") cal.warned = true;
  if (what === "loading") state.loading = true;
  go("home");
  if (what === "loading") setTimeout(() => { state.loading = false; if (state.page === "home") redraw(); }, 2500); // (Long enough to look at)
});
WINDOWS.alarm = () => ({ title: "⏰ Dentist", body: `<div class="wholeEntry">${mark("bell", 30)}<div><b class="bigAmount">In 1 hour, at 10:00 AM</b><p class="hint">12 Oak Avenue, 30 minutes to get there</p></div></div>${buttons(btn("Stop", "close", "main"))}` });
WINDOWS.idle = () => ({ title: "Still There?", body: `<p>You'll be signed out in <b>45 seconds</b>, since nothing has been tapped for a while.</p>${buttons(btn("Stay Signed In", "close", "main"), btn("Logout", "go|front"))}` });

/* ===============================
 *  HOME'S CARDS THAT ONLY SHOW SOMETIMES
 * =============================== */
const startCard = () => `<section class="topCard" data-card="Getting Started" id="start"><div class="partHead"><h2>Welcome! Three Steps To Get Started</h2>${iconBtn("close", "Hide getting started", "hideCard|start")}</div>
  <ol class="steps3"><li><h3>1. Your starting balance</h3>${hint("What's in your bank account right now, after today's purchases so far?")}<div class="two">${field("Bank", moneyBox("", "Bank"))}${field("Savings (if any)", moneyBox("", "Savings"))}</div>${btn("Set", "changed|Set the starting balance", "main")}</li>
  <li><h3>2. Your recurring entries</h3>${hint("Add paychecks, rent, and bills once, and they fill in every day they land on.")}${btn("Add Recurring Entries", "go|recurring")}</li>
  <li><h3>3. A daily reminder, if you like</h3>${hint("A heads-up on days that need a look, as a notification or on your calendar.")}${btn("Set Up Reminders", "go|settings/reminders")}</li></ol></section>`;
const waitingCard = () => `<section class="topCard" data-card="Entries To Add" id="waiting"><div class="partHead"><h2>Entries To Add</h2>${btn("Add All", "allWaiting|Added 3 waiting entries", "main small")}${iconBtn("close", "Hide them for now", "hideCard|waiting")}</div>${hint("Made with a Quick Budget or Quick Calendar icon on another device. Add each one, or delete it.")}
  ${rows([["cost", "Coffee", `-$4.50, ${mmdd(0)}, from Alex's Phone`], ["cost", "Birthday Cake", `-$32.00, ${mmdd(2)}, a placeholder`], ["event", "Soccer Practice", `${mmdd(3)}, 5:00 PM, from the Kitchen Tablet`]].map(([kind, name, about]) => row({ lead: kind === "event" ? `<span class="event-blue">${mark(kind, 18)}</span>` : mark(kind, 18), name, about, side: btn("Add", `oneWaiting|Added ${name}`, "main small") + btn("Delete", `oneWaiting|Deleted ${name}`, "no small") })))}</section>`;
ACTIONS.hideCard = (button, name) => { state[name] = false; redraw(); };
ACTIONS.oneWaiting = (button, words) => {
  const menuRow = button.closest("li");
  if (menuRow.parentElement.children.length === 1) state.waiting = false;
  menuRow.remove();
  changed(words);
  if (!state.waiting) redraw();
};
ACTIONS.allWaiting = (button, words) => { state.waiting = false; redraw(); changed(words); };
const bobWarning = () => `<section class="topCard bobCard" data-card="Bob's Warnings" id="warnings"><img src="/Resources/Bob.webp" alt="" width="64" height="64"><div class="stack"><h2>Bob's Warnings</h2><p>In Bank goes to <b>-$38.15</b> on ${longDate(dateAt(LOWEST_PLACE + SLIDE))}, the day the dentist (-$610.00) lands. Your paycheck is the next day.</p>${buttons(btn("Go To That Day", "goLowest"), btn("Okay", "okayBob", "main"), ask("Okay puts his warnings away on this device for the rest of the day."))}</div></section>`;
ACTIONS.okayBob = () => { cal.warned = false; redraw(); say("Put away until tomorrow"); };
