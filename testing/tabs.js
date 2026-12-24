// Testing, the dock's pages: Kitchen, Lists, Bob, Snapshot, and the Menu. First, what every page with an Edit button
// shares: dragging rows into order (or the arrow keys on their grip), and checking them to delete.
"use strict";

const editing = {}; // The pages and cards whose Edit is on, by name
const editBtn = (name, words = "Edit") => btn(editing[name] ? "Done" : `${icon("pencil", 16)}${words}`, `edit|${name}`, editing[name] ? "main small" : "small", `data-edit="${name}"`);
ACTIONS.edit = (button, name) => {
  editing[name] = !editing[name];
  const inWindow = button.closest("dialog");
  if (inWindow) $(".windowBody", inWindow).innerHTML = WINDOWS[inWindow.dataset.name]().body;
  else redraw();
  $(`[data-edit="${name}"]`, inWindow || document)?.focus({ preventScroll: true });
};
const grip = (name) => `<button type="button" class="iconBtn grip" aria-label="Move ${esc(name)}: drag it, or use the up and down arrow keys">${icon("drag", 20)}</button>`;
// In Edit, a row gets a grip and a checkbox before it
const editRow = (on, name, html) => on ? html.replace('<li class="row">', `<li class="row"><span class="rowSide">${grip(name)}${tick(`<span class="sr">Pick ${esc(name)}</span>`, false)}</span>`) : html;
ACTIONS.deletePicked = (button, id) => {
  const picked = $$(`#${id} .rowSide .tick[aria-checked=true]`).map((one) => one.closest("li"));
  if (!picked.length) return say("Check something first");
  for (const one of picked) one.remove();
  changed(`Deleted ${picked.length}`);
};

const sorting = { item: null };
document.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest?.(".grip");
  if (!handle) return;
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  handle.focus({ preventScroll: true });
  sorting.item = handle.closest("li, .snapCard");
  sorting.item.classList.add("moving");
});
document.addEventListener("pointermove", (event) => {
  if (!sorting.item) return;
  const over = document.elementFromPoint(event.clientX, event.clientY)?.closest("li, .snapCard");
  if (!over || over === sorting.item || over.parentElement !== sorting.item.parentElement) return;
  const after = over.compareDocumentPosition(sorting.item) & Node.DOCUMENT_POSITION_PRECEDING; // (It's after the one moving)
  over[after ? "after" : "before"](sorting.item);
  sorting.moved = true;
});
for (const name of ["pointerup", "pointercancel"]) document.addEventListener(name, () => {
  if (!sorting.item) return;
  sorting.item.classList.remove("moving");
  if (sorting.moved) changed("Moved it");
  sorting.item = null;
  sorting.moved = false;
});
document.addEventListener("keydown", (event) => {
  const handle = event.target.closest?.(".grip");
  if (!handle || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
  event.preventDefault();
  const item = handle.closest("li, .snapCard");
  const other = event.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling;
  if (!other) return;
  other[event.key === "ArrowUp" ? "before" : "after"](item);
  handle.focus();
  changed("Moved it");
});
// A section's heading folds its rows away
ACTIONS.fold = (button) => {
  const shut = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", String(!shut));
  for (let next = button.closest("li").nextElementSibling; next && !next.classList.contains("rowSection"); next = next.nextElementSibling) next.hidden = shut;
};
const sectionRow = (name, on = false, about = "") => `<li class="rowSection">${on ? grip(name) : ""}<button type="button" class="foldBtn" aria-expanded="true" data-do="fold">${icon("down", 16)}${name}${about ? ` <small>${about}</small>` : ""}</button>${on ? btn("Change", `open|section|${name}`, "small") : ""}</li>`;
const NAMED = { section: "Home", list: "Camping", group: "Vacation" }; // (What a name's box suggests)
WINDOWS.section = (name = "", kind = "section") => {
  const what = kind[0].toUpperCase() + kind.slice(1);
  const gone = { section: "What's in it stays.", list: "Its items go with it.", group: "Its lists and their items go with it." }[kind];
  return { title: name ? `Change ${what}` : `New ${what}`, body: `${field("Name", box(name, NAMED[kind], `maxlength="60"`))}${buttons(btn("Save", `save|${name ? "Renamed" : "Added"} a ${kind}`, "main"), name && name !== "Shopping" ? btn("Delete", `open|sure|Delete ${name}?|${gone}|Delete|Deleted the ${kind} ${name}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};

/* ===============================
 *  KITCHEN
 * =============================== */
const PANTRY_WORDS = { low: "It's on the Shopping list", short: "Short for a meal", both: "Low, and short for a meal" };
// A food in the Pantry
function pantryRow(food, i) {
  const about = [food.until ? `Until ${mmdd(food.until)}` : "", food.low ? `Low at ${food.low}` : "", PANTRY_WORDS[food.state]].filter(Boolean).join(". ");
  return editRow(editing.pantry, food.food, row({ lead: food.state ? mark(food.state === "low" ? "low" : "short", 18) : icon("kitchen", 18), name: food.food, about, right: food.amount ? `${food.amount} ${food.unit}` : "Always there", tone: food.state ? "tone-meal" : "", action: `open|food|${i}` }));
}
let recipeWords = "";
const recipeRows = () => {
  const found = RECIPES.filter((recipe) => recipe.title.toLowerCase().includes(recipeWords.toLowerCase()));
  return found.length ? rows(found.map((recipe) => row({ lead: mark(recipe.short ? "short" : "meal", 18), name: recipe.title, about: recipe.short ? "The Pantry can't make it now" : `${recipe.foods.length} foods`, action: `open|recipe|${RECIPES.indexOf(recipe)}`, side: iconBtn("plus", `Put ${recipe.title} on the calendar`, `open|recipeOn|${recipe.title}`) }))) : `<p class="empty">No recipe has that in its title.</p>`;
};
PAGES.kitchen = {
  title: "Kitchen",
  about: "What you have, and what you can make",
  draw: () => `<div class="columns"><div>
      ${part(`Pantry <small class="count">${PANTRY.filter((one) => one.food).length}</small>`, `<ul class="rows" id="pantryRows">${PANTRY.map((food, i) => food.section ? sectionRow(food.section, editing.pantry) : pantryRow(food, i)).join("")}</ul>${editing.pantry ? buttons(btn(`${icon("plus", 16)}Section`, "open|section"), btn("Select All", "pickAll|pantryRows"), btn("Delete Checked", "deletePicked|pantryRows", "no")) : ""}
        <h3>Meals Need</h3>${hint(`Through ${mmdd(34 - TODAY_AT)}, these aren't in the Pantry at all.`)}${rows(row({ lead: mark("short", 18), name: "Tortillas", about: "Tacos x2 needs 16", right: "16 each" }))}`, { fold: true, id: "pantry", tools: `${btn(`${icon("plus", 16)}Add Food`, "open|food|new", "main small")}${editBtn("pantry")}` })}
    </div><div>
      ${part(`Recipes <small class="count">${RECIPES.length}</small>`, `${box(recipeWords, "Find a recipe", `aria-label="Find a recipe" id="recipeFind"`)}<div id="recipeRows">${recipeRows()}</div>`, { fold: true, id: "recipes", tools: btn(`${icon("plus", 16)}New Recipe`, "open|recipe|new", "main small") })}
      ${part(`Your Foods <small class="count">${FOODS.length}</small>`, `${hint("Every food you've used, each with its unit. Boxes offer them as you type.")}<ul class="rows" id="foodRows">${FOODS.map(([food, unit, other]) => editRow(editing.foods, food, row({ name: food, about: other ? `Also ${other}` : "", right: unit, action: `open|oneFood|${food}|${unit}|${other || ""}` }))).join("")}</ul>${editing.foods ? buttons(btn("Select All", "pickAll|foodRows"), btn("Delete Checked", "deletePicked|foodRows", "no")) : ""}`, { fold: false, id: "foods", tools: editBtn("foods") })}
      ${buttons(btn(`${icon("gear", 16)}Kitchen Settings`, "go|settings/kitchen"))}
    </div></div>`
};
document.addEventListener("input", (event) => {
  if (event.target.id !== "recipeFind") return;
  recipeWords = event.target.value;
  $("#recipeRows").innerHTML = recipeRows();
});
ACTIONS.pickAll = (button, id) => { for (const one of $$(`#${id} .tick`)) one.setAttribute("aria-checked", "true"); };
WINDOWS.food = (i) => {
  const food = PANTRY[i] || {};
  return { title: food.food || "Add Food", body: `${foodsList}${field("Food", box(food.food || "", "Rice", `list="foods"`))}
    <div class="two">${field("Amount", box(food.amount || "", "4", `inputmode="decimal"`))}${field("Unit", list(["each", "oz", "lbs", "cups", "cans", "gallons"], food.unit || "each"))}</div>
    <div class="two">${field("Expires", dateBox(food.until ? day(food.until) : "", "Expiration day"))}${field(`Low at ${ask("At this amount or below, it's low: it goes on the Shopping list.")}`, box(String(food.low || ""), "1", `inputmode="decimal"`))}</div>
    ${buttons(btn(food.food ? "Save" : "Add Food", `save|${food.food ? `Changed ${food.food}` : "Added a food"}`, "main"), food.food ? btn("Delete", `open|sure|Delete ${food.food}?|It comes out of the Pantry. Recipes and meals stay.|Delete|Deleted ${food.food}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};
WINDOWS.recipe = (i) => {
  const recipe = RECIPES[i];
  const lines = recipe ? recipe.foods.map((food) => { const [, many = "", unit = "", name] = /^(?:([\d.]+) )?(?:(oz|lb|cups?|cans?) )?(.*)$/.exec(food); return foodLine(many, { lb: "lbs", cup: "cups", can: "cans" }[unit] || unit || "each", name); }).join("") : foodLine();
  return { title: recipe ? recipe.title : "New Recipe", body: `${recipe?.short ? hint(`${mark("short", 16)} The Pantry doesn't have enough for this now.`) : ""}${field("Title", box(recipe?.title || "", "Tacos"))}
    <div class="field"><span class="label">Foods</span>${foodsList}${lines}${btn(`${icon("plus", 16)}Add A Food`, "addLine|food", "small")}</div>
    ${field("Notes", area(recipe?.note || "", "How it's made"))}
    ${buttons(btn("Save", `save|${recipe ? `Changed ${recipe.title}` : "Added a recipe"}`, "main"), recipe ? btn(`${icon("calendar", 17)}Put On The Calendar`, `open|recipeOn|${recipe.title}`) + btn("Delete", `open|sure|Delete ${recipe.title}?|Meals that follow it keep what it had.|Delete|Deleted ${recipe.title}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};
WINDOWS.recipeOn = (title) => ({ title: `${title} On The Calendar`, body: `<div class="two">${field("Day", dateBox(day(1), "Day"))}${field("Times the recipe", box("1", "1", `inputmode="decimal"`))}</div>${repeatFields()}${buttons(btn("Add Meal", `saveAll|Added ${title} to the calendar`, "main"), btn("Cancel", "close", "plain"))}` });
WINDOWS.oneFood = (food, unit, other) => ({ title: food, body: `${field("Name", box(food))}${field("Unit used last", list(["each", "oz", "lbs", "cups", "cans", "gallons"], unit))}${field("Other names", box(other, "Diced Tomatoes, Canned Tomatoes"), "They count as the same food in the Pantry")}${buttons(btn("Save", `save|Changed ${food}`, "main"), btn("Cancel", "close", "plain"))}` });

/* ===============================
 *  LISTS
 * =============================== */
let groupShown = "Shopping";
const FROM_KITCHEN = { low: "Low in the Pantry", short: "A meal needs it", both: "Low, and a meal needs it" };
const itemAbout = (item) => [FROM_KITCHEN[item.from], item.on ? mmdd(item.on) : "", item.often].filter(Boolean).join(", ");
// An item on a list
function itemRow(name, item, i) {
  const label = `${item.done ? "<s>" : ""}${item.title}${item.done ? "</s>" : ""}`;
  return `<li class="row ${item.from ? "fromKitchen" : ""}">${item.from ? `<span class="rowLead">${mark(item.from === "low" ? "low" : "short", 18)}</span>` : `<button type="button" class="tick" role="checkbox" aria-checked="${!!item.done}" aria-label="${item.title}, done" data-do="flip|checkItem|${name}|${i}"><span class="tickBox" aria-hidden="true">${icon("check", 16)}</span></button>`}<button type="button" class="rowMain" data-do="open|item|${groupShown}|${name}|${i}"><span class="rowWords"><span class="rowName">${label}</span>${itemAbout(item) ? `<span class="rowAbout">${itemAbout(item)}</span>` : ""}</span>${item.bell ? mark("bell", 16) : ""}</button></li>`;
}
const listCard = (name, items) => part(name, `<ul class="rows">${items.map((item, i) => itemRow(name, item, i)).join("")}</ul>
  <div class="withButton addItem">${box("", name === "Shopping" ? "Add bread" : "Add an item", `aria-label="Add to ${name}" data-list="${name}"`)}${btn("Add", `quickItem|${name}`)}</div>
  ${items.some((item) => item.done) ? buttons(btn("Remove Checked", `removeDone|${name}`, "small")) : ""}`, { id: `list-${name.toLowerCase().replace(/ /g, "-")}`, tools: editing.lists ? `${iconBtn("up", `Move ${name} up`, "changed|Moved a list")}${iconBtn("down", `Move ${name} down`, "changed|Moved a list")}${btn("Change", `open|section|${name}|list`, "small")}` : "" });
PAGES.lists = {
  title: "Lists",
  about: "Anything to get, do, or remember",
  draw: () => {
    const lists = Object.entries(LISTS[groupShown]);
    const half = Math.ceil(lists.length / 2);
    return `<div class="groupBar">${choice("group", Object.keys(LISTS), groupShown, "Groups")}<span class="buttons">${editBtn("lists", "Edit Lists")}${btn("Edit Groups", "open|groups", "small")}${editing.lists ? btn(`${icon("plus", 16)}List`, "open|section||list", "small") : ""}</span></div>
    <div class="columns"><div>${lists.slice(0, half).map(([name, items]) => listCard(name, items)).join("")}</div><div>${lists.slice(half).map(([name, items]) => listCard(name, items)).join("")}</div></div>
    ${buttons(btn(`${icon("gear", 16)}Kitchen Settings`, "go|settings/kitchen"), btn(`${icon("lists", 16)}Quick Lists For Your Home Screen`, "go|quick-lists"))}`;
  }
};
document.addEventListener("chosen", (event) => {
  if (event.target.dataset.name !== "group") return;
  groupShown = event.detail;
  redraw(`[data-name=group] [aria-checked=true]`);
});
ACTIONS.checkItem = (button, name, i) => { LISTS[groupShown][name][i].done = button.getAttribute("aria-checked") === "true"; redraw(`#list-${name.toLowerCase().replace(/ /g, "-")} li:nth-child(${+i + 1}) .tick`); };
ACTIONS.quickItem = (button, name) => {
  const input = $(`[data-list="${name}"]`);
  if (!input.value.trim()) { input.focus(); return say("Type an item first"); }
  LISTS[groupShown][name].push({ title: esc(input.value.trim()) });
  redraw(`[data-list="${name}"]`);
  changed("Added an item");
};
ACTIONS.removeDone = (button, name) => { LISTS[groupShown][name] = LISTS[groupShown][name].filter((item) => !item.done); redraw(`[data-list="${name}"]`); changed("Removed what was checked"); };
document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.matches?.("[data-list]")) ACTIONS.quickItem(null, event.target.dataset.list);
});
WINDOWS.item = (groupName, name, i) => {
  const item = LISTS[groupName][name][i];
  if (item.from) return { title: item.title, body: `<p>${FROM_KITCHEN[item.from]}. It comes off by itself once the Pantry has enough.</p>${buttons(btn("Got It: Add To The Pantry", `save|Added ${item.title} to the Pantry`, "main"), btn("Open The Pantry", "go|kitchen/pantry"), btn("Close", "close", "plain"))}` };
  return { title: item.title, body: `${titlesList}${itemFields({ ...item, list: name }, false)}${buttons(btn("Save", `save|Changed ${item.title}`, "main"), btn("Delete", `open|sure|Delete ${item.title}?|Undo can bring it back.|Delete|Deleted ${item.title}`, "no"), btn("Cancel", "close", "plain"))}` };
};
WINDOWS.groups = () => ({ title: "Groups", body: `<ul class="rows">${Object.keys(LISTS).map((name) => `<li class="row">${grip(name)}<div class="rowMain"><span class="rowWords"><span class="rowName">${name}</span><span class="rowAbout">${Object.keys(LISTS[name]).join(", ")}</span></span></div><span class="rowSide">${btn("Rename", `open|section|${name}|group`, "small")}${name === "Shopping" ? "" : btn("Delete", `open|sure|Delete ${name}?|Its lists and their items go with it.|Delete|Deleted the group ${name}`, "no small")}</span></li>`).join("")}</ul>${hint("Shopping can be renamed and moved, but never deleted.")}${buttons(btn(`${icon("plus", 16)}New Group`, "open|section||group", "main"), btn("Done", "close", "plain"))}` });

/* ===============================
 *  BOB
 * =============================== */
// Each of Bob's cards: what it says now, whether it's on, its warnings, and what its window shows
const CARDS = {
  goals: { name: "Goals", on: true, warn: true, says: "Savings is on track. Visa is $118.20 short by June", look: true, help: "Amounts for In Bank or an account to reach, and what reaching them takes." },
  payday: { name: "Payday", on: true, says: `The next one is ${mmdd(5 - TODAYS_PLACE)}, $1240.00`, help: "When the next paycheck is, and about how much usually goes out before the one after it." },
  pace: { name: "Spending Pace", on: true, says: "$196.35 this week, near a usual week's $204.10", help: "What went out in the last 7 days besides bills, next to a usual week." },
  bills: { name: "Big Bills", on: true, warn: true, says: `Dentist, $610.00, on ${mmdd(18 - TODAYS_PLACE)}`, look: true, help: "Bills of $200 or more in the next 60 days that don't come often." },
  weekly: { name: "Weekly Check", on: true, says: "The next one is Sunday", help: "On Sundays, a reminder to compare In Bank with the real bank." },
  catchup: { name: "Catchup Entries", on: false, says: "Off", help: "How much slipped by in the last 30 days, from the Catchup entries." },
  refunds: { name: "Refunds", on: true, says: "Returning Haircut would keep In Bank from going as low", help: "When In Bank would go below $0, purchases a refund could help with." },
  business: { name: "Business", on: false, says: "Off", help: "What the business made this month, and what the owners took out. For a budget with Business Mode on." }
};
const WAVES = [["Needs", 1180.4, "s1", "$1180.40 of $1300.00"], ["Wants", 386.2, "s2", "$386.20 of $400.00"], ["Future", 400, "s3", "$400.00, goal 20% of gains"], ["Undefined", 78.55, "s5", "No goal"]];
const waveTotal = WAVES.reduce((sum, [, amount]) => sum + amount, 0);
const spectrum = () => `<div class="spectrum" role="group" aria-label="The spectrum">${WAVES.map(([name, amount, slot]) => `<button type="button" class="${slot}" data-css="flex-grow: ${amount}" aria-label="${name}: ${money(amount)}, ${Math.round(amount / waveTotal * 100)}%" data-do="open|wave|${name}">${amount > 200 ? `<span>${name}</span>` : ""}</button>`).join("")}</div>${rows(WAVES.map(([name, amount, slot, goal], i) => row({ lead: `<span class="swatch ${slot}"></span>`, name, about: goal, right: `${money(amount)}, ${Math.round(amount / waveTotal * 100)}%`, action: `open|wave|${name}` })))}`;
const bobRow = (name, value, about, action = "") => row({ name, about, right: value, action });
let compared = ["In Bank", "Savings", "Spent"];
const upTo = (end, bends) => bends.map((part) => Math.round(end * part * 100) / 100); // (A line that adds up to its amount)
const COMPARE_GROUPS = {
  Money: { "In Bank": GRAPH.bank, Savings: GRAPH.savings, Visa: GRAPH.visa, Car: GRAPH.car.map((value) => value * .06 - 6120), Total: GRAPH.bank.map((value, i) => value + GRAPH.savings[i]) },
  "Added Up": { Spent: GRAPH.spent, Purchases: upTo(517.1, [0, .1, .16, .31, .42, .5, .64, .77, .86, 1]), "Catchup Entries": upTo(28, [0, 0, 0, .4, .4, .4, .4, .7, 1, 1]), "Big Bills": upTo(1210, [0, 0, .3, .3, .3, .5, .5, .5, .5, 1]) },
  Wavelengths: { Needs: upTo(3541.2, [0, .13, .22, .35, .46, .55, .68, .78, .88, 1]), Wants: upTo(1158.6, [0, .08, .2, .28, .41, .56, .63, .8, .91, 1]), Future: upTo(1200, [0, 0, .17, .33, .33, .5, .67, .67, .83, 1]) },
  Tracker: { Food: upTo(1093.6, [0, .1, .24, .34, .45, .54, .68, .8, .9, 1]), Home: upTo(4585.2, [0, .29, .33, .34, .62, .66, .67, .95, .98, 1]), "Car (Tracker)": upTo(1548, [0, .06, .26, .33, .39, .6, .66, .73, .93, 1]) },
  "Each Month": { "Recurring Bills": GRAPH.bank.map(() => -2264.89), "Recurring Gains": GRAPH.bank.map(() => 2686.67) }
};
const COMPARE = Object.assign({}, ...Object.values(COMPARE_GROUPS));
const lineList = `<select class="box" aria-label="Line to add">${Object.entries(COMPARE_GROUPS).map(([group, lines]) => `<optgroup label="${group}">${Object.keys(lines).map((name) => `<option ${name === "Visa" ? "selected" : ""}>${name}</option>`).join("")}</optgroup>`).join("")}</select>`;
PAGES.bob = {
  title: "Bob",
  about: "He looks ahead, so you can",
  draw: () => `<section class="highlights" data-card="Bob's Highlights" id="highlights"><img src="/Resources/Bob.webp" alt="Bob" width="104" height="104"><div class="stack"><h2>Bob's Highlights</h2>
      <ul class="plainList"><li class="needsLook">In Bank goes to <b>-$38.15</b> on ${shortDate(dateAt(LOWEST_PLACE + SLIDE))}. ${`<button type="button" class="linkBtn" data-do="goLowest">See it</button>`}</li><li>Paid off: <b>Visa in 8 months</b>, and Car in 21.</li><li>You spent <b>$196.35</b> this week, near a usual week.</li><li>"${"My focus is steady and kind."}"</li></ul></div></section>
    <div class="columns"><div>
      ${part("Bob's Bits", rows(Object.entries(CARDS).map(([key, card]) => row({ lead: `<span class="lookDot ${card.look && card.on ? "look" : ""}">${icon(card.look && card.on ? "bolt" : card.on ? "check" : "minus", 18)}</span>`, name: card.name, about: card.on ? card.says : "Off", right: card.on ? "On" : "Off", action: `open|bobCard|${key}` }))), { about: "Each one's switch is in its window. A bolt means it needs a look.", id: "bits" })}
      ${part("Wavelength Planning", `<div class="two">${field("Days", list(["Past 30 Days", "Past 2 Weeks", "Past 3 Months", "Since Last Paycheck", "From And To"]))}${group("Shows", choice("waveView", ["Amounts", "Shares"]))}</div>${spectrum()}${buttons(btn("Add Or Change Wavelengths", "open|waves"), btn("What Isn't On One Yet", "open|wave|Undefined"))}${toggle("Wavelength Planning", true)}${toggle("Warnings", false, "Bob says so on Home when a goal is 85% used")}`, { fold: true, id: "waves" })}
    </div><div>
      ${part("Spectrum Graph", `<div class="withButton">${lineList}${btn("Add", "compare")}</div><div class="chips">${compared.map((name) => `<span class="dayChip">${name}<button type="button" class="chipDrop" aria-label="Take off ${name}" data-do="uncompare|${name}">${icon("close", 14)}</button></span>`).join("")}</div>${compared.length ? graph("Compared", compared.map((name) => ({ name, points: COMPARE[name] }))) : `<p class="empty">Add a line to compare.</p>`}<div class="two">${field("Start date", dateBox(day(-90), "Start date"))}${field("Show through", dateBox(day(0), "Show through"))}</div>`, { fold: true, id: "graph" })}
      ${part("In Bank And Equity", `${rows(bobRow("In Bank", money(IN_BANK[TODAYS_PLACE]), `Lowest: -$38.15 on ${shortDate(dateAt(LOWEST_PLACE + SLIDE))}`, "open|bobGraph|In Bank"), bobRow("Equity", "-$3435.00", "Every account together. With In Bank: -$2033.15", "open|equityOn"))}`, { fold: true, id: "data" })}
      ${part("Paydays And Spending", rows(bobRow("Paydays", "Every 2 weeks", `Next: ${mmdd(5 - TODAYS_PLACE)}. $741.60 usually goes out between them`, "open|bobGraph|Paydays"), bobRow("Purchases", "$517.10", "The last 30 days, besides bills", "open|bobGraph|Purchases"), bobRow("A usual week", "$204.10", "Averaged over 4 months", "open|bobGraph|Spent Each Week"), bobRow("Catchup entries", "$28.00", "The last 30 days", "open|bobGraph|Catchup Entries")), { fold: false, id: "paydays" })}
      ${part("Bills And The Tracker", rows(bobRow("Bills", "$2264.89", "A month, without transfers", "go|recurring"), bobRow("Big bills", "$610.00", "The next 60 days", "open|bobCard|bills"), bobRow("Tracker", "6 rows", "Where it goes, by category", "open|tracker")), { fold: false, id: "tracker" })}
    </div></div>`
};
ACTIONS.compare = (button) => {
  const name = button.previousElementSibling.value;
  if (compared.includes(name)) return say(`${name} is already on the graph`);
  if (compared.length === 5) return say("Five lines is the most that can be told apart");
  compared.push(name);
  redraw("#graph select");
};
ACTIONS.uncompare = (button, name) => { compared = compared.filter((one) => one !== name); redraw("#graph select"); };

const GOALS = [["Savings", "$3240.00 of $5000.00 by June", 65, "On track", "done"], ["Visa paid off", "-$640.00 of $0.00 by June", 48, "$118.20 short: $24.00 more from each payday until then", "over"], ["New Laptop", "$1401.85 of $1600.00 in bank", 88, "When the budget gets there: about 4 months", ""]];
const cardBody = {
  goals: () => `${rows(GOALS.map(([name, about, percent, words, tone], i) => `<li class="row"><button type="button" class="rowMain" data-do="open|goal|${i}"><span class="rowWords"><span class="rowName">${name}</span>${bar(percent, `${percent}% of the way`, tone)}<span class="rowAbout">${about}. ${words}</span></span><span class="rowRight">${percent}%</span>${icon("right", 16)}</button></li>`))}${buttons(btn(`${icon("plus", 16)}New Goal`, "open|goal|new", "main"))}<h3>Goals Over Time</h3>${graph("Goals over time", [{ name: "Savings", points: [38, 42, 42, 46, 50, 51, 55, 59, 59, 65] }, { name: "Visa paid off", points: [20, 24, 17, 30, 26, 36, 32, 43, 41, 48] }, { name: "New Laptop", points: [57, 88, 49, 96, 43, 82, 99, 54, 93, 88] }], { unit: "%" })}`,
  payday: () => `<p>The next payday is <b>${longDate(dateAt(5 + SLIDE))}</b>. About <b>$741.60</b> usually goes out before the one after it, besides bills.</p>${graph("In Bank between paydays", [{ name: "In Bank", points: GRAPH.bank }])}`,
  pace: () => `<p><b>$196.35</b> went out in the last 7 days besides bills. A usual week is <b>$204.10</b>.</p>${bar(96, "96% of a usual week")}${graph("Spent each week", [{ name: "Spent", points: [180, 240, 150, 204, 310, 190, 220, 175, 230, 196] }])}`,
  bills: () => `${rows(row({ lead: mark("cost", 18), name: "Dentist", about: `${longDate(dateAt(18 + SLIDE))}`, right: "-$610.00", action: "goLowest" }), row({ lead: mark("cost", 18), name: "Garden Club", about: "In 4 months, every 12 months", right: "-$90.00" }))}`,
  weekly: () => `<p>On Sundays, compare In Bank with your real bank. Find what makes up any difference and add it. For what can't be found, type what the bank says, and Bob adds a Catchup entry.</p>${buttons(btn("Type What The Bank Says", `open|setBank|${TODAY_AT}`))}`,
  catchup: () => `<p>Catchup entries came to <b>$28.00</b> in the last 30 days. At $100.00 or more, Bob says purchases are slipping by.</p>`,
  refunds: () => `<p>In Bank goes to <b>-$38.15</b> on ${shortDate(dateAt(LOWEST_PLACE + SLIDE))}. Is a refund possible?</p>${rows([["Groceries", "-$84.35", 0], ["Haircut", "-$25.50", -1], ["Pharmacy", "-$22.50", -2]].map(([name, amount, when]) => row({ lead: mark("cost", 18), name, about: mmdd(when), right: amount })))}`,
  business: () => `<p>This month The Shop took in <b>$2140.00</b> and spent <b>$1312.40</b>. Sam took out $300.00.</p>${buttons(btn("Open Business", "go|business"))}`
};
WINDOWS.bobCard = (key) => {
  const card = CARDS[key];
  return { title: card.name, wide: key === "goals", body: `${hint(card.help)}<div class="two">${toggle("On", card.on, "", "cardOn", `cardOn|${key}`)}<div data-when="cardOn=on">${toggle("Warnings", !!card.warn, "Bob says so on Home too")}</div></div><div data-when="cardOn=on" class="stack">${cardBody[key]()}</div><div data-when="cardOn=off"><p class="empty">Off. Turn it on, and Bob keeps an eye on it.</p></div>` };
};
ACTIONS.cardOn = (button, key) => { CARDS[key].on = button.getAttribute("aria-checked") === "true"; if (CARDS[key].says === "Off") CARDS[key].says = "Nothing needs a look"; if (state.page === "bob") redraw(); };
WINDOWS.goal = (i) => {
  const goal = GOALS[i];
  return { title: goal ? goal[0] : "New Goal", body: `${goal ? `${bar(goal[2], `${goal[2]}% of the way`, goal[4])}<p>${goal[1]}. ${goal[3]}.</p>` : ""}
    ${field("Title (if you like)", box(goal ? goal[0] : "", "New Laptop"))}${field("Follow a gem", list(["None", "Car Loan", "Visa", "Rainy Day"]))}
    ${field("For", list(["In Bank, $1401.85", "Total, -$2033.15", "Savings, $3240.00", "Cash, $85.00", "Visa, -$640.00", "Car, -$6120.00"], "Savings, $3240.00"))}
    ${group("Amount", `<div class="amountRow">${choice("goalIn", ["$", "%"], "$", "Dollars, or a percent")}${choice("goalSign", ["Positive", "Negative"], "Positive", "Above or below zero")}${moneyBox(goal ? "5000.00" : "", "Amount")}</div>`, "In %, it's a share of the account's limit, like 30% of a card's Max")}${field("By (if there's a day)", dateBox(goal ? day(170) : "", "By"))}
    <h3>How You'll Get There</h3><div class="two">${field("How often", list(["Every 2 weeks", "Every month", "Every week"]))}${field("How much each time", moneyBox(goal ? "146.67" : "", "How much each time"))}</div>
    ${goal ? "" : hint("Any two of how often, how much, and the day work out the third.")}
    ${buttons(btn("Save", `save|${goal ? `Changed the goal ${goal[0]}` : "Added a goal"}`, "main"), goal ? btn("Make A Gem", `save|Made a gem from ${goal[0]}`) + btn("Delete", `open|sure|Delete the goal ${goal[0]}?|The account and its money stay.|Delete|Deleted the goal ${goal[0]}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};
WINDOWS.wave = (name) => ({ title: name, body: `<p>${name === "Undefined" ? "These titles aren't on a wavelength yet. Tap one's wavelength to put every entry with that title on it." : `What went out on ${name} in the past 30 days, biggest first.`}</p>${rows(({ Needs: [["Rent", "-$1350.00"], ["Groceries", "-$344.55"], ["Electric", "-$118.40"]], Wants: [["Dinner Out", "-$62.50"], ["Coffee", "-$27.00"], ["Streaming", "-$15.49"]], Future: [["Rainy Day", "-$400.00"]], Undefined: [["Haircut", "-$25.50"], ["Gift", "-$20.00"], ["Market", "-$28.40"]] })[name].map(([title, amount]) => name === "Undefined" ? `<li class="row"><div class="rowMain"><span class="rowWords"><span class="rowName">${title}</span><span class="rowAbout">${amount}</span></span></div><span class="rowSide">${["Needs", "Wants", "Future"].map((one) => btn(one, `waved|${title}|${one}`, "small")).join("")}</span></li>` : row({ name: title, right: amount })))}` });
ACTIONS.waved = (button, title, one) => { button.closest("li").remove(); changed(`Put ${title} on ${one}`); };
const WAVE_GOALS = { Needs: ["1300.00", "$", "1500.00", "$"], Wants: ["400.00", "$", "20", "%"], Future: ["20", "%", "", "$"] };
function waveLine(name, slot) {
  const [goal, goalIn, most, mostIn] = WAVE_GOALS[name] || ["", "$", "", "$"], fixed = name === "Undefined", called = name || "the new one";
  return `<li class="row waveRow" data-line>${fixed ? "" : grip(called)}<div class="waveLine"><span class="swatch ${slot}"></span>${box(name, "Fun", `aria-label="Name" maxlength="30" ${fixed ? "readonly" : ""}`)}
    ${fixed ? `<span class="hint">What isn't on one yet</span>` : `<label class="waveGoal"><span class="hint">Goal</span>${box(goal, "None", `aria-label="Goal for ${called}" inputmode="decimal"`)}${list(["$", "%"], goalIn, `Goal for ${called}: dollars, or a percent of what comes in`)}</label><label class="waveGoal"><span class="hint">Max</span>${box(most, "None", `aria-label="Max for ${called}" inputmode="decimal"`)}${list(["$", "%"], mostIn, `Max for ${called}: dollars, or the biggest share`)}</label>`}</div>${fixed ? "" : iconBtn("close", `Take out ${called}`, name ? `open|sure|Take out ${name}?|Its titles go to Undefined.|Take It Out|Took out ${name}` : "dropLine")}</li>`;
}
WINDOWS.waves = () => ({ title: "Wavelengths", wide: true, body: `${hint("From the longest to the shortest. A goal is what to spend or put away, and a max is never to go past. In %, it's a share of what comes in.")}${field("Goals are for", list(["Each month", "Each 2 weeks", "Each week"]))}<ul class="rows">${WAVES.map(([name, , slot]) => waveLine(name, slot)).join("")}</ul>${btn(`${icon("plus", 16)}Add A Wavelength`, "addLine|wave", "small")}${buttons(btn("Save", "save|Changed the wavelengths", "main"), btn("Cancel", "close", "plain"))}` });
WINDOWS.bobGraph = (name) => ({ title: name, wide: true, body: `${graph(name, name === "In Bank" ? [{ name: "In Bank", points: GRAPH.bank }] : [{ name, points: GRAPH.spent }])}<div class="two">${field("Start date", dateBox(day(-90), "Start date"))}${field("Show through", dateBox(day(0), "Show through"))}</div>` });
WINDOWS.equityOn = () => ({ title: "Equity", wide: true, body: `${field("On", dateBox(day(180), "On"), "Any day up to 10 years ahead, counting everything planned until then")}${table(["Account", "Now", "Then"], [["In Bank", "$1401.85", "$905.70"], ...ACCOUNTS.filter((one) => one.name).map((one) => [one.max ? `${one.name}<br><small>Max ${money(one.max)}</small>` : one.name, money(one.now), money(one.later)]), ["<b>Total</b>", "<b>-$2033.15</b>", "<b>$2301.95</b>"]])}${graph("Equity", [{ name: "Savings", points: GRAPH.savings }, { name: "Visa", points: GRAPH.visa }])}${buttons(btn("Open Equity", "go|equity"))}` });

const TRACKER = [["Income"], ["Paychecks", "$7440.00", "gain", "Paycheck, Bonus"], ["Spending"], ["Food", "-$1093.60", "cost", "Groceries, Coffee, Lunch, Dinner Out"], ["Home", "-$4585.20", "cost", "Rent, Electric, Internet, Water Bill"], ["Car", "-$1548.00", "cost", "Gas, Car Insurance, Car Payment"], ["Health", "-$632.50", "cost", "Pharmacy, Dentist"], ["Unknown", "-$28.00", "cost", "Catchup"]];
WINDOWS.tracker = () => ({ title: "Tracker", wide: true, body: `<div class="two">${field("From", dateBox(day(-90), "From"))}${field("To", dateBox(day(0), "To"))}</div>${box("", "Find a row, or a title in one", `aria-label="Find a row, or a title in one" id="trackerFind"`)}
  <ul class="rows" id="trackerRows">${TRACKER.map(([name, amount, kind, about]) => amount ? editRow(editing.tracker, name, row({ lead: mark(kind, 18), name, about, right: amount, tone: `tone-${kind}`, action: `open|trackerRow|${name}` })) : sectionRow(name, editing.tracker)).join("")}</ul>
  ${buttons(btn(`${icon("plus", 16)}New Row`, "open|trackerRow|new", "main"), editBtn("tracker"), editing.tracker ? btn("Delete Checked", "deletePicked|trackerRows", "no") : "")}` });
document.addEventListener("input", (event) => {
  if (event.target.id !== "trackerFind") return;
  const words = event.target.value.toLowerCase();
  for (const one of $$("#trackerRows .row")) one.hidden = !one.textContent.toLowerCase().includes(words);
});
WINDOWS.trackerRow = (name) => {
  const found = TRACKER.find((one) => one[0] === name && one[1]);
  return { title: found ? name : "New Row", wide: true, body: `${field("Name", box(found ? name : "", "Food"))}${field("Titles it counts", area(found ? found[3] : "", "Groceries, Coffee"), "Each title with a comma between. Titles compare without capitals or punctuation")}${group("Counts", choice("counts", ["All", "Costs", "Gains"]))}${toggle("Count transfers", false)}${toggle("Add their interest", false, "What the accounts' interest came to")}${found ? graph(name, [{ name, points: GRAPH.spent }]) : ""}${buttons(btn("Save", `save|${found ? `Changed the row ${name}` : "Added a tracker row"}`, "main"), found ? btn("Search Them", "open|search") + btn("Delete", `open|sure|Delete the row ${name}?|Its entries stay.|Delete|Deleted the row ${name}`, "no") : "", btn("Cancel", "close", "plain"))}` };
};

/* ===============================
 *  SNAPSHOT
 * =============================== */
const SNAPS = {
  "In Bank Today": () => `<button type="button" class="snapBig" data-do="open|setBank|${TODAY_AT}">$1401.85</button>`,
  "Lowest After Today": () => `<button type="button" class="snapBig tone-below" data-do="open|lowest">-$38.15</button><p class="hint">On ${longDate(dateAt(LOWEST_PLACE + SLIDE))}</p>`,
  Compacted: () => rows([["Savings", "$3240.00"], ["Visa", "-$640.00"], ["Next payday", mmdd(5 - TODAYS_PLACE)], ["Food", "-$1093.60"]].map(([name, right]) => row({ name, right, action: "open|equityOn" }))),
  "In Bank": () => graph("In Bank", [{ name: "In Bank", points: GRAPH.bank }]),
  "Next 7 Days": () => rows([0, 1, 2, 3, 4, 5, 6].flatMap((i) => eventsAt(TODAY_AT + i).map((event) => row({ lead: `<span class="${CALENDARS[event.on].ink}">${mark("event", 18)}</span>`, name: event.title, about: `${mmdd(i)}${event.from === undefined ? "" : `, ${HOURS(event.from)}`}` })))),
  Shopping: () => rows(LISTS.Shopping.Shopping.slice(0, 5).map((item) => row({ lead: icon("lists", 18), name: item.title }))) + link("Open Lists", "lists", "textLink"),
  "Savings Goal": () => `${bar(65, "65% of the way", "done")}<p>$3240.00 of $5000.00 by June. On track.</p>`,
  Upcoming: () => rows(row({ lead: mark("cost", 18), name: "Garden Club", about: day(120), right: "-$90.00", tone: "tone-placeholder" }), row({ lead: mark("cost", 18), name: "Car Registration", about: day(64), right: "-$142.00", tone: "tone-cost" }))
};
let snapOrder = Object.keys(SNAPS);
PAGES.snapshot = {
  title: "Snapshot",
  about: "The numbers you want, in one look",
  tools: () => iconBtn(editing.snapshot ? "check" : "pencil", editing.snapshot ? "Done" : "Edit", "edit|snapshot", `data-edit="snapshot"`),
  draw: () => `${editing.snapshot ? `<div class="buttons">${btn(`${icon("plus", 16)}Add A Card`, "open|addCard", "main")}${btn("Add To Home Screen", "open|homeScreen|Snapshot")}${hint("Drag a card by its bars, or drop one on another's middle to make a Compacted card.")}</div>` : ""}
    <div class="snaps">${snapOrder.map((name) => `<section class="snapCard" data-card="${name}" id="snap-${name.toLowerCase().replace(/ /g, "-")}"><div class="partHead">${editing.snapshot ? grip(name) : ""}<h2>${name}</h2>${editing.snapshot ? iconBtn("close", `Take off ${name}`, `dropSnap|${name}`) : ""}</div>${SNAPS[name]()}</section>`).join("")}
    ${editing.snapshot || !snapOrder.length ? `<button type="button" class="addCard" aria-label="Add a card here" data-do="open|addCard">${icon("plus", 30)}</button>` : ""}</div>
    ${editing.snapshot ? "" : buttons(btn("Add To Home Screen", "open|homeScreen|Snapshot"))}`
};
ACTIONS.dropSnap = (button, name) => { snapOrder = snapOrder.filter((one) => one !== name); redraw(`[data-edit="snapshot"]`); changed(`Took ${name} off Snapshot`); };
WINDOWS.addCard = () => ({ title: "Add A Card", body: `${rows(row({ name: "Compacted", about: "One card that holds others, a line each", action: "addSnap|Compacted" }), row({ name: "Section", about: "A heading across the page", action: "open|section" }), ...[["Main Budget", "In Bank, Lowest, Today, Upcoming"], ["Bob", "His highlights, goals, wavelengths, and data"], ["Tracker", "A row's total"], ["Equity", "An account's balance"], ["Recurring Entries", "One's amount and next day"], ["Gems And Crystals", "From the calculators"], ["Calendar", "A Calendar Fractal's next 7 days"], ["Lists", "A list's first items"], ["Graphs", "Any of Bob's lines"]].map(([name, about]) => row({ name, about, action: `open|cardGroup|${name}` })))}` });
WINDOWS.cardGroup = (name) => ({ title: name, body: rows(Object.keys(SNAPS).map((one) => row({ name: one, about: snapOrder.includes(one) ? "Already on the page" : "Tap to add it", action: `addSnap|${one}` }))) });
ACTIONS.addSnap = (button, name) => closeAll(() => {
  if (snapOrder.includes(name)) return say(`${name} is already on the page`);
  snapOrder.push(name);
  redraw();
  changed(`Added ${name} to Snapshot`);
});

/* ===============================
 *  MENU
 * =============================== */
const menuCard = (key, name, about, action = "") => `<li><a class="menuCard" href="${action || `#/${key}`}">${PLACES[key]?.picture ? `<img src="${PLACES[key].picture}" alt="" width="30" height="30">` : icon(PLACES[key]?.icon || { "quick-budget": "bolt", "quick-calendar": "calendar", "quick-lists": "lists", front: "logout", guide: "note", privacy: "lock" }[key], 26)}<span><b>${name}</b><span class="hint">${about}</span></span></a></li>`;
PAGES.menu = {
  title: "Menu",
  about: "Everything else",
  draw: () => `<div class="menuGroups">
    <section data-card="Money" id="money"><h2>Money</h2><ul>${menuCard("recurring", "Recurring", "Bills, paychecks, and what repeats")}${menuCard("equity", "Equity", "Accounts outside In Bank")}${menuCard("paycheck", "Paycheck Calculator", "What you take home")}${menuCard("accrual", "Accrual Calculator", "Paying it off, or saving up")}${menuCard("business", "Business", "The Shop: its books and owners")}${menuCard("taxes", "Taxes", "Get ready for tax season, with Bob")}</ul></section>
    <section data-card="Your Budget" id="budget"><h2>Your Budget</h2><ul>${menuCard("budgets", "Budgets &amp; Calendars", "Budgets, calendars, spreadsheets, and sharing")}${menuCard("logs", "Change Logs", `Every change, and who made it${state.theirs ? `. ${state.theirs} new` : ""}`)}${menuCard("settings", "Settings", "Reminders, themes, and your account")}</ul></section>
    <section data-card="Your Home Screen" id="quick"><h2>For Your Home Screen</h2><ul>${menuCard("quick-budget", "Quick Budget", "Add an entry with no login")}${menuCard("quick-calendar", "Quick Calendar", "Your calendar, with no login")}${menuCard("quick-lists", "Quick Lists", "Your lists, with no login")}</ul></section>
    <section data-card="More" id="more"><h2>More</h2><ul>${menuCard("guide", "How Prismal Planning Works", "Every page, rule, and feature")}${menuCard("privacy", "Privacy &amp; Terms", "What's kept, and what isn't")}${menuCard("front", "Logout", "To the front page")}</ul></section>
    </div>${buttons(btn("Things You'd Only See Sometimes", "open|about"))}`
};
