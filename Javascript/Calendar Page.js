// Calendar Page: the home page. The bar's In Bank and Lowest, Bob's message (his card opens his page, and shows his
// warnings over the calendar, see BOB'S WARNINGS), and the calendar's days. The calendar shows any five weeks, from a year
// before the budget began to five years from today (THE CALENDAR'S CONTROLS moves it), with the budget's entries, the
// calendar's (Fractals.js), or both. How a day looks in the weeks is in Calendar Look.js, and the day that's open under
// them is in Process Budget.js (THE OPEN DAY).

// =====================================================================
// #region SETUP
// =====================================================================

window.workspaceReady.then((loaded) => {
  if (!loaded) {
    const bob = document.getElementById("bobMessage");
    if (bob) bob.textContent = "Couldn't load your budget data. Please refresh to try again.";
    // The calendar's first day says "Loading..." until the budget is there
    const firstDay = document.querySelector(".elastic-table .cell-content");
    if (firstDay) firstDay.textContent = "Couldn't load your budget";
    return;
  }
  renderHome();
  wireCalendar();
  wireCalendarHeader();
  wireGettingStarted();
  showWelcome();
  // (What did the meals that passed use? Never over what a link, or a step of Bob's, opened the page for)
  if (!openedByLink() && !readSession("prismal_bob_show")) whenPageIn(() => window.KitchenUI?.askUsed());
  wireQuickWaiting();
  wireCalendarWaiting();
  wireBobWarnings();
  wireShownAccount();
  wireFigures();
  openLinkedDay();
  openLinkedSetup();
  document.getElementById("quickEntryButton")?.addEventListener("click", (event) => openQuickEntrySetup(event.currentTarget));
  document.getElementById("quickCalendarButton")?.addEventListener("click", (event) => openQuickCalendarSetup(event.currentTarget));
  document.getElementById("lookAheadButton")?.addEventListener("click", (event) => openLookAheadPanel(event.currentTarget));
  // The calendar's entries come in after the budget's, so the budget never waits on them
  window.Fractals.load().then((calendar) => {
    if (!calendar) BudgetUI.showToast("Couldn't load your calendar's entries. Refresh to try again.", true);
  });
  // Right after a sign-in: turn notifications on here? (once, above the Welcome card and the calendar)
  window.PushNotifications?.askAfterSignIn(document.getElementById("gettingStarted")).catch(error => console.warn("Couldn't check notifications on this device:", error));
});

document.addEventListener("budget:updated", (event) => {
  if (!workspaceLoaded) return;
  // (A search that changed nothing else: Home's days don't show it, so they aren't drawn again)
  if (event.detail && event.detail.search) return;
  renderHome();
});

// The calendar's entries, the fractals checked, or what the calendar shows changed: the days draw again (the open one too)
document.addEventListener("fractals:changed", () => {
  if (!workspaceLoaded) return;
  renderCalendar();
  renderCalendarWaiting();
  refreshGuestDay();
  if (CLASSIC_STYLE && activeEditCell) refitZoomedDay(); // (The day itself is what's open there, at its new size)
});

// A reminder's bell tapped (REMINDER SQUARES in Process Budget.js) changes which days have the yellow bar: only the bars and
// bells change then (the days stay as they are, so the open day doesn't move under the next tap)
document.addEventListener("reminders:ok", (event) => {
  if (!workspaceLoaded) return;
  if (!event.detail || !event.detail.squares) return renderCalendar();
  const mode = window.Fractals.view();
  const glows = (date) => mode !== "calendar" && remindedToday().has(date.getTime());
  document.querySelectorAll(".elastic-table td").forEach(td => {
    const time = dayTime(td);
    if (time === null) return;
    const date = new Date(time);
    const was = td.classList.contains("isReminded");
    td.classList.toggle("isReminded", glows(date));
    // (A day's label says whether it's yellow: labelDay)
    const day = was !== td.classList.contains("isReminded") ? budgetDayAt(date) : null;
    if (day) labelDay(td, date, shownDayText(day.text, date));
  });
  document.querySelectorAll(".listDay[data-date]").forEach(section => {
    const date = createSafeMidnight(section.dataset.date, true);
    if (!isNaN(date.getTime())) section.classList.toggle("isReminded", glows(date));
  });
  BudgetUI.refreshReminderSquares();
});

// Settings' Kitchen Settings switches (on this device, or in another tab) change which days glow red or orange
document.addEventListener("kitchen:settings", () => {
  if (!workspaceLoaded) return;
  renderCalendar();
  refreshGuestDay();
});

// Coming back to the page shows what another device (or someone sharing an entry) changed on the calendar meanwhile
document.addEventListener("visibilitychange", () => {
  if (workspaceLoaded && document.visibilityState === "visible") window.Fractals.load(true);
});

// With a budget, a calendar, or an entry shared, what someone else changes on the calendar shows within a minute while
// Home stays on the screen (the budget itself is checked more often, see liveCheck in Process Budget.js, and waits the
// same way)
const CALENDAR_LOOK_MS = 60000;
setInterval(() => {
  if (!workspaceLoaded || document.visibilityState !== "visible" || liveUpdateWaits()) return;
  if (budgetIsShared() || window.Fractals.withOthers()) window.Fractals.look();
}, CALENDAR_LOOK_MS);

// Draw everything on Home from the budget
function renderHome() {
  renderGettingStarted();
  renderQuickWaiting();
  renderCalendarWaiting();
  renderCalendar();
  renderInfoRow();
}

//#endregion

// =====================================================================
// #region QUICK BUDGET ENTRIES TO ADD (from other devices' Quick Budget icons; see holdQuickEntries in Process Budget.js)
// =====================================================================
// Each waiting entry with Add (it goes into the budget like a New Entry, and Undo can take it back) and Delete (it's
// gone, never added), and Add All when there are more than one. The card goes away once none are waiting.

let quickWaitingBusy = false; // Add All is adding them, one at a time

// Add All adds each waiting entry in turn, then says how many went in (and the first that couldn't). One the API held
// back for its caps against bot accounts stops it there: the rest stay waiting, and the toast says why.
function wireQuickWaiting() {
  document.getElementById("quickWaitingAll")?.addEventListener("click", async () => {
    if (quickWaitingBusy) return;
    quickWaitingBusy = true;
    renderQuickWaiting();
    let added = 0;
    let firstProblem = null;
    for (const quick of [...waitingQuickEntries]) {
      const result = await addWaitingQuickEntry(quick.id);
      if (result.ok) added++;
      else if (!firstProblem) firstProblem = `${describeQuickEntry(quick.entry)}: ${result.message}`;
      if (result.capped) break;
    }
    quickWaitingBusy = false;
    renderQuickWaiting();
    if (added > 0) BudgetUI.showToast(`Added ${added} quick ${added === 1 ? "entry" : "entries"}.`);
    if (firstProblem) BudgetUI.showToast(`Couldn't add ${firstProblem}`, true);
  });
}

// The card's list, drawn again whenever what's waiting changes (hidden while nothing is)
function renderQuickWaiting() {
  const card = document.getElementById("quickWaiting");
  const list = document.getElementById("quickWaitingList");
  if (!card || !list) return;
  card.hidden = waitingQuickEntries.length === 0;
  list.replaceChildren(...waitingQuickEntries.map(quickWaitingRow));
  const all = document.getElementById("quickWaitingAll");
  all.hidden = waitingQuickEntries.length < 2;
  all.disabled = quickWaitingBusy;
}

// One waiting entry: its type and title over its amount and day, with Add and Delete (a placeholder's words are yellow)
function quickWaitingRow(quick) {
  const entry = quick.entry;
  const row = BudgetUI.element("li", `waitingItem${entry.placeholder ? " isPlaceholder" : ""}`);
  const sprite = QUICK_ENTRY_TYPES[entry.type] || "";
  const day = createSafeMidnight(entry.date, true);
  const shown = formatMoney(entry.amount) + (typeof entry.percent === "number" ? ` (${showPercent(entry.percent)})` : "");
  const amount = BudgetUI.element("span", `waitingAmount${entry.amount < 0 ? " negative" : entry.amount > 0 ? " positive" : ""}`, shown);
  const details = BudgetUI.element("span", "waitingDetails");
  details.append(amount, ` on ${isNaN(day.getTime()) ? entry.date : showDate(day)}${entry.placeholder ? " (a placeholder)" : ""}`);
  const text = BudgetUI.noTranslate(BudgetUI.element("span", "waitingText"));
  text.append(BudgetUI.element("span", `waitingTitle${String(entry.note ?? "").trim() ? " hasNote" : ""}`, `${sprite ? sprite + " " : ""}${capitalize(String(entry.title || ""))}`), details);
  const add = BudgetUI.element("button", "budgetButton primary waitingAdd", "Add");
  add.type = "button";
  add.setAttribute("aria-label", `Add ${describeQuickEntry(entry)}`);
  add.disabled = quickWaitingBusy;
  add.addEventListener("click", async () => {
    if (quickWaitingBusy) return;
    quickWaitingBusy = true;
    renderQuickWaiting();
    const result = await addWaitingQuickEntry(quick.id);
    quickWaitingBusy = false;
    renderQuickWaiting();
    if (result.ok) BudgetUI.showToast(`Added ${describeQuickEntry(entry)}.`);
    else BudgetUI.showToast(result.message, true);
  });
  const remove = BudgetUI.element("button", "budgetButton danger waitingDelete", "Delete");
  remove.type = "button";
  remove.setAttribute("aria-label", `Delete ${describeQuickEntry(entry)}`);
  remove.disabled = quickWaitingBusy;
  remove.addEventListener("click", async () => {
    if (quickWaitingBusy || !window.confirm(`Delete ${describeQuickEntry(entry)}? It won't be added to your budget.`)) return;
    quickWaitingBusy = true;
    renderQuickWaiting();
    const result = await deleteWaitingQuickEntry(quick.id);
    quickWaitingBusy = false;
    renderQuickWaiting();
    if (result.ok) BudgetUI.showToast(`Deleted ${describeQuickEntry(entry)}.`);
    else BudgetUI.showToast(result.message, true);
  });
  row.append(text, add, remove);
  return row;
}

//#endregion

// =====================================================================
// #region GETTING STARTED (a new budget's first steps)
// =====================================================================
// A new budget starts at $0, so its first step says what's in the bank: a ⭕️ Transfer titled Starting
// Balance on today (it changes In Bank, but isn't a gain), and for savings, the default account's balance
// (like typing it on Equity: no entry, so it isn't counted as a gain). The card only shows the first time a
// budget opens (the account's first sign-in, or a new budget: GETTING_STARTED_KEY in Process Budget.js), until the
// starting balance and a recurring entry are there or it's hidden with ×.

const STARTING_BALANCE = "Starting Balance";

// Is this budget's first time open (the account's first sign-in, or a new budget), with the card not done or hidden yet?
function isGettingStarted() {
  let stored = null;
  try { stored = localStorage.getItem(GETTING_STARTED_KEY); } catch (e) { return false; }
  if (!stored || !budgetInfo) return false;
  return stored === String(budgetInfo.id) || (stored === "1" && budgetInfo.first && budgetInfo.owned);
}

// Was the page opened by a link to a day, an entry, or an icon's setup? (A window that opens by itself waits, then.)
const openedByLink = () => location.hash !== "" || /[?&](day|event)=/.test(location.search);

// The window for picking how the site looks on this device, each choice shown as it's picked. A new account's first window has
// the style and the theme (over the Getting Started card). Any other account gets the style once on each device, with what
// changed when the site got its second one (LOOK_SEEN_KEY, Boot.js); a link to a day, an entry, or an icon's setup goes
// first, and it waits for the next time Home opens. Picking the other style opens the page again in it, and the window too.
function showWelcome() {
  let waiting = null;
  try {
    waiting = localStorage.getItem(WELCOME_KEY) || (localStorage.getItem(LOOK_SEEN_KEY) || openedByLink() ? null : "look");
    if (!waiting) return;
    localStorage.setItem(LOOK_SEEN_KEY, "1");
    localStorage.removeItem(WELCOME_KEY);
  } catch (e) {
    return;
  }
  const isNew = waiting !== "look";
  const openAgain = () => { try { localStorage.setItem(WELCOME_KEY, waiting); } catch (e) {} };
  BudgetUI.openPanel({
    origin: null,
    title: isNew ? "Welcome! Pick Your Look" : "A New Look",
    build(form, panel) {
      const words = (text) => BudgetUI.element("p", "panelText", text);
      const style = BudgetUI.field("Style", BudgetUI.styleChoices({ before: openAgain }));
      if (!isNew) {
        form.append(
          words("Prismal Planning has a new style, Modern. Your budget and settings are the same, and so is everything it does. Some buttons are in new places: the ? at the top of each page says where."),
          words("The style it had before is Classic. Pick either one for this device, here or any time in Settings, under Style And Theme."),
          style,
          BudgetUI.buttonRow([{ label: "Done", kind: "primary", onClick: () => panel.close() }])
        );
        return;
      }
      form.append(
        words("Pick how Prismal Planning looks on this device. Both can always be changed later in Settings, under Style And Theme."),
        style,
        BudgetUI.field("Theme", BudgetUI.pictureChoices({
          label: "Theme",
          choices: BudgetUI.THEME_INFO.map(theme => ({ ...theme, swatch: theme.key })),
          picked: Themes.saved(),
          async onPick(theme) {
            if (!(await Moves.spread(() => Themes.set(theme)))) BudgetUI.showToast("This browser isn't keeping site data, so the theme can't be saved.", true);
          }
        })),
        BudgetUI.buttonRow([{ label: "Start Planning", kind: "primary", onClick: () => panel.close() }])
      );
    }
  });
}

// The card is done for good (both steps are done, or it was hidden)
function finishGettingStarted() {
  try { localStorage.removeItem(GETTING_STARTED_KEY); } catch (e) {}
}

// Which of Getting Started's steps are done: { balance, recurring }
function gettingStartedSteps() {
  const hasHistory = historyData.slice(1).some(row => row.some(cell => String(cell ?? "").trim() !== ""));
  const hasStartingBalance = calendarData.some(row => row.some(cell =>
    String(cell ?? "").split("\n").some(line => extractTitle(line) === cleanString(STARTING_BALANCE))));
  const hasRecurring = recurringData.slice(2).some(row => !["", "-"].includes(String(row[0] ?? "").trim()));
  return { balance: hasHistory || hasStartingBalance, recurring: hasRecurring };
}

// On the first sign-in, the card shows (its done steps marked) until both are done or it's hidden
function renderGettingStarted() {
  const card = document.getElementById("gettingStarted");
  if (!card) return;
  const steps = gettingStartedSteps();
  if (isGettingStarted() && steps.balance && steps.recurring) finishGettingStarted();
  card.hidden = !isGettingStarted();
  if (card.hidden) return;
  document.getElementById("startBalanceStep").classList.toggle("done", steps.balance);
  document.getElementById("startBalanceForm").hidden = steps.balance;
  const done = document.getElementById("startBalanceDone");
  done.hidden = !steps.balance;
  done.textContent = "Done. It's a ⭕️ Starting Balance entry on today, so tap today to change it.";
  document.getElementById("startRecurringStep").classList.toggle("done", steps.recurring);
}

// The card's × and its starting balance form. Its boxes are typed like a cash register (Budget UI.js), and the bank's
// has − and + beside it for an account that's overdrawn.
let startBalanceSign = 1;
function wireGettingStarted() {
  document.getElementById("gettingStartedHide")?.addEventListener("click", () => {
    finishGettingStarted();
    document.getElementById("gettingStarted").hidden = true;
  });
  document.getElementById("startBalanceForm")?.addEventListener("submit", setStartingBalance);
  const bank = document.getElementById("startBalance");
  if (bank) {
    const signs = BudgetUI.segmented([{ key: -1, label: "−", name: "Overdrawn" }, { key: 1, label: "+", name: "Not overdrawn" }], 1, (key) => { startBalanceSign = key; });
    signs.el.classList.add("startSign");
    signs.el.setAttribute("aria-label", "Overdrawn (−) or not (+)");
    bank.after(signs.el);
    BudgetUI.cashRegister(bank, (key) => {
      startBalanceSign = key;
      signs.set(key);
    });
  }
  const savings = document.getElementById("startSavings");
  if (savings) BudgetUI.cashRegister(savings);
}

// "1,500.00", "$1500", or "1500,50" -> the amount (to the cent); null when it isn't an amount. Blank is 0.
function readStartAmount(text) {
  if (!String(text).trim()) return 0;
  const amount = readMoneyInput(text);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : null;
}

// Set: today's ⭕️ Starting Balance, and savings as the default account's balance today
async function setStartingBalance(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const typedBalance = readStartAmount(document.getElementById("startBalance").value);
  const balance = typedBalance === null ? null : startBalanceSign * Math.abs(typedBalance);
  const savings = readStartAmount(document.getElementById("startSavings").value);
  if (balance === null) return BudgetUI.showToast("Enter what's in your bank account, like 1500.00 (tap − first if it's overdrawn).", true);
  if (savings === null || savings < 0) return BudgetUI.showToast("Enter what's in savings, like 3000.00, or leave it blank.", true);
  if (Math.abs(balance) > MAX_AMOUNT || savings > MAX_AMOUNT) return BudgetUI.showToast(AMOUNT_TOO_BIG, true);

  form.querySelectorAll("input, button").forEach(control => { control.disabled = true; });
  const savingsAccount = accountRows().find(account => isDefaultAccount(account.row)) || accountRows()[0];
  let result = await addCalendarEntry({ title: STARTING_BALANCE, sprite: "⭕️", amount: balance, date: today });
  if (result.ok && savings > 0 && savingsAccount) {
    result = await saveAccount({ name: savingsAccount.name, balance: savings }, savingsAccount.index);
  }
  form.querySelectorAll("input, button").forEach(control => { control.disabled = false; });
  if (!result.ok) return BudgetUI.showToast(result.message || "Couldn't set the starting balance. Please try again.", true);
  if (result.saved === false) return BudgetUI.warnIfUnsaved(result);
  BudgetUI.showToast(savings > 0 && savingsAccount
    ? `Starting balance set: ${formatMoney(balance)} in the bank, and ${formatMoney(savings)} in ${savingsAccount.name}.`
    : `Starting balance set: ${formatMoney(balance)}.`);
}

//#endregion

// =====================================================================
// #region CALENDAR
// =====================================================================

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Home's calendar shows five weeks, the budget's own (CALENDAR_ROWS and CALENDAR_DAYS in Process Budget.js).

// The five weeks showing. They start on the budget's own week (this week's Sunday); the calendar's header moves them to
// any five weeks in its range (calendarRange in Process Budget.js), where each day is drawn from wherever the budget has
// it: History, its calendar, or the days after it as the daily update will fill them in. viewAnchor: the day they were
// moved to show (it's in their first week); viewStart: their Sunday.
let viewAnchor = null;
let viewStart = null;

// Do the five weeks showing start on the budget's own week?
const showsOwnWeeks = () => !viewStart || viewStart.getTime() === gridStartDate.getTime();

// The day in one of the calendar's 35 spots
const dayAt = (index) => (showsOwnWeeks() ? gridDates[Math.floor(index / 7)][index % 7] : addDays(viewStart, index));

// The last day showing
const lastDayShown = () => dayAt(CALENDAR_DAYS - 1);

// A link to a day (a Change Logs change's Go To: /?day=YYYY-MM-DD) moves the calendar there and opens that day once
// the page has slid in. A reminder's notification also names what it's about: &entry= (an entry's title on that day,
// whose options open) or &event= (a calendar entry, whose window opens, for the day in &day=). They come off the
// address, so going back or reloading doesn't open them again.
function openLinkedDay() {
  const params = new URLSearchParams(location.search);
  if (!params.has("day") && !params.has("event")) return;
  try { history.replaceState(history.state, "", location.pathname + location.hash); } catch (e) {}
  openLinkedItem({ day: params.get("day"), entry: params.get("entry"), event: params.get("event") });
}

// Open a day, an entry on it, or a calendar entry (see openLinkedDay). Layout.js calls it too, for a notification tapped
// while Home is already open.
function openLinkedItem({ day: dayText = null, entry = null, event = null } = {}) {
  const day = dayText ? createSafeMidnight(dayText, true) : null;
  const goodDay = day && !isNaN(day.getTime());
  if (!goodDay && !event) return;
  // (A list item's reminder opens the Lists page, at its list)
  const list = entry && !event ? listItemNamed(entry, goodDay ? day : null) : null;
  if (list) return transitionTo(`/menu/lists.html#list-${list}`);
  if (goodDay) moveCalendar(day);
  whenPageIn(async () => {
    if (event) {
      const calendar = window.Fractals.data() || await window.Fractals.load();
      const found = calendar && calendar.events.find(item => String(item.id) === String(event));
      if (found) return window.Fractals.openEvent(null, found, goodDay ? formatToYMD(day) : found.start);
      if (!goodDay) return BudgetUI.showToast("That calendar entry isn't on your calendar anymore.", true);
    }
    zoomBudgetDay(day);
    if (entry) requestAnimationFrame(() => openRemindedEntry(day, entry));
  });
}

// Do something once the page has slid in (its scrolling is off until then), or in 3 seconds at most
function whenPageIn(work) {
  const started = Date.now();
  const look = () => {
    if (document.documentElement.style.overflowY === "hidden" && Date.now() - started < 3000) requestAnimationFrame(look);
    else work();
  };
  look();
}
window.openLinkedItem = openLinkedItem;

// The list (its id) holding the list item a reminder names, "Milk (Shopping)" (Process Budget.js listReminders), when no
// budget entry on its day has that title; or null
function listItemNamed(title, day) {
  const wanted = String(title).trim().toLowerCase();
  const onDay = day && String(budgetDayAt(day)?.text || "").split("\n").some((line) => {
    const parsed = readLine(line);
    return !parsed.blank && !parsed.system && String(parsed.title || "").trim().toLowerCase() === wanted;
  });
  if (onDay) return null;
  for (const group of kitchenData?.lists?.groups || []) {
    for (const list of group.lists) {
      if (list.items.some(item => `${item.title} (${list.name})`.toLowerCase() === wanted)) return list.id;
    }
  }
  return null;
}

// The open day's entry with this title (a reminder's, which can have its Equity accounts after it), opened as if tapped
function openRemindedEntry(day, title) {
  const cell = activeEditCell;
  const text = budgetDayAt(day)?.text;
  if (!cell || !text) return;
  const wanted = String(title).trim().toLowerCase();
  const lines = String(text).split("\n");
  const named = [...cell.querySelectorAll("[data-line]")].map((lineEl) => {
    const parsed = readLine(lines[Number(lineEl.dataset.line)] || "");
    return { lineEl, name: !parsed.blank && !parsed.system ? String(parsed.title || "").trim().toLowerCase() : "" };
  }).filter(line => line.name);
  // (Its own title first, so "Rent" never opens for "Rent Payment" on the same day)
  const match = (named.find(line => line.name === wanted) || named.find(line => wanted.startsWith(`${line.name} `) || wanted.startsWith(`${line.name},`)))?.lineEl;
  if (match) match.click();
  else BudgetUI.showToast(`${title} isn't on that day anymore.`, true);
}

// Move the calendar so a day is in its first week (kept inside the calendar's range). An open day closes first, unless
// keepDay (the calendar is moving to it: showWeeksOf).
function moveCalendar(date, keepDay = false) {
  const shown = gridDates[0] ? dayAt(0).getTime() : 0;
  const range = calendarRange();
  const anchor = date < range.first ? range.first : date > range.last ? range.last : createSafeMidnight(date);
  const latest = addDays(range.last, -(CALENDAR_DAYS - 1));
  const start = addDays(anchor, -anchor.getDay());
  viewAnchor = anchor;
  viewStart = start > latest ? latest : start;
  if (activeEditCell && !keepDay) closeZoomedDay(true);
  listScrollTo = "today";
  renderCalendar();
  renderLowestCard(); // (It follows the five weeks showing)
  if (!keepDay && gridDates[0]) BudgetUI.slideWeeks(dayAt(0).getTime() - shown);
}

// The weeks with a day in them, for one that's opening (Process Budget.js openDayOf): the budget's own five weeks when it's
// in those
window.showWeeksOf = (date) => moveCalendar(date >= gridStartDate && date <= gridEndDate ? today : date, true);

// Draw each day of the five weeks (Process Budget.js drawDay) and the water under them. The weekdays over the days come from
// the days themselves. The budget's own five weeks are drawn from its calendar; any days the calendar was moved to are
// drawn from wherever the budget has them (fillGuestDay). List Mode draws the same days as one list instead
// (renderCalendarList).
function renderCalendar() {
  const own = showsOwnWeeks();
  const card = document.querySelector(".calendarCard");
  if (card) card.dataset.view = window.Fractals.view();
  if (!gridDates[0]) return;
  window.Fractals.prepare(formatToYMD(dayAt(0)), formatToYMD(lastDayShown()));
  document.querySelectorAll(".elastic-table:not(.guestDays) thead th").forEach((th, c) => {
    th.textContent = WEEKDAYS[dayAt(c).getDay()];
  });

  const cells = document.querySelectorAll(".elastic-table:not(.guestDays) td");
  cells.forEach((td, index) => {
    const r = Math.floor(index / 7);
    const c = index % 7;
    const date = dayAt(index);
    if (!td.querySelector(".cell-content")) return;
    if (!own) {
      delete td.dataset.row;
      delete td.dataset.col;
      fillGuestDay(td, budgetDayAt(date) || { date, text: formatToMMDD(date), kind: "blank" });
      return;
    }
    if (!calendarData[r]) return;
    delete td.dataset.date;
    delete td.dataset.kind;
    td.dataset.row = r;
    td.dataset.col = c;
    drawDay(td, date, calendarData[r][c] ?? "");
  });
  window.CalendarLook?.drawWater(dayAt(0));
  renderCalendarNav();
  renderCalendarList();
  BudgetUI.markTapAdded();
  BudgetUI.daysDrawn(dayAt(0).getTime());
}

// A day opened or closed: the weeks' heights change, and their water with them
document.addEventListener("openday:changed", () => {
  if (workspaceLoaded && gridDates[0]) window.CalendarLook?.drawWater(dayAt(0));
});

// Taps on the calendar: filling a waiting date box, and the quick menu of an entry held down or right-clicked. (A tap that
// opens a day or one of its entries is its style's: Open Day.js and Classic Days.js)
function wireCalendar() {
  const calendarTable = document.querySelector(".elastic-table");
  if (!calendarTable) return;

  // While a date field is waiting, tapping a day fills it in instead of opening the day
  calendarTable.addEventListener("click", BudgetUI.pickTappedDay, true);

  if (CLASSIC_STYLE) calendarTable.addEventListener("click", zoomedLineTap);

  // An entry right-clicked in the weeks, or held down where its line shows: its quick menu (Edit, Move, Copy, Delete), for
  // the line or the mark nearest the finger (BudgetUI.dayLineUnder). The day doesn't open. A day the calendar was moved to
  // is read the way a tap reads it.
  const QUICK_LINES = ".lineEntry, .fractalEvent, .dayMark[data-line], .dayMark[data-event]";
  BudgetUI.wireQuickMenus(calendarTable, QUICK_LINES, (target, point) => {
    const td = target.closest("td");
    if (!td || td.classList.contains("isZoomClosing") || window.CalendarLook?.glassOn()) return false;
    if (target.dataset.event) return window.Fractals?.quickMenu(target, point);
    const lineIndex = Number(target.dataset.line);
    if (td.dataset.row === undefined) {
      const time = dayTime(td);
      const day = time === null ? null : budgetDayAt(new Date(time));
      const line = day ? String(day.text).split("\n")[lineIndex] : "";
      if (!line) return false;
      return BudgetUI.entryQuickMenu(target, line, day.date, { lineIndex, inHistory: day.kind === "history", point });
    }
    const r = Number(td.dataset.row);
    const c = Number(td.dataset.col);
    const line = String(calendarData[r][c]).split("\n")[lineIndex];
    if (!line) return false;
    return BudgetUI.entryQuickMenu(target, line, gridDates[r][c], { lineIndex, point });
  }, BudgetUI.dayLineUnder(QUICK_LINES));
}

//#endregion

// =====================================================================
// #region THE CALENDAR'S CONTROLS (what it shows, the fractals, and moving it)
// =====================================================================
// In the bar: the month and the year (lists), and Today between ‹ and › (each moves to a month's first week). In its View
// window: three checks for what the calendar shows (the budget, the calendar's entries, and meals; kept in this browser),
// Calendar Fractals (the list of calendars to check, Fractals.js), and List Mode (LIST MODE).

// The header's buttons: what the calendar shows, the fractal list, and the ways to move it (the year list runs over the
// calendar's range)
function wireCalendarHeader() {
  const viewBox = document.getElementById("calendarView");
  if (!viewBox) return;
  // (Three checks, each on or off: the budget's lines, the calendar's entries, and meals. Changed somewhere else, like a
  // zoomed day's own three, it shows here too.)
  const view = window.Fractals.viewChecks("calendarView segmented");
  view.id = "calendarView";
  viewBox.replaceWith(view);
  window.Fractals.wirePicker(document.getElementById("fractalPicker"));

  const range = calendarRange();
  // (‹ goes to the month of the day before the first one showing, so partway through a month it's that month's first week,
  // and it always moves)
  document.getElementById("calendarPrev").addEventListener("click", () => moveCalendar(firstOfMonth(addDays(dayAt(0), -1))));
  document.getElementById("calendarNext").addEventListener("click", () => moveCalendar(firstOfMonth(viewAnchor || today, 1)));
  document.getElementById("calendarToday").addEventListener("click", () => moveCalendar(today));
  // The month and the year: each a list, which moves the calendar to that month's first week
  const month = document.getElementById("calendarMonth");
  MONTHS.forEach((name, index) => month.appendChild(new Option(name, String(index))));
  month.addEventListener("change", () => moveCalendar(new Date((viewAnchor || today).getFullYear(), Number(month.value), 1)));
  const year = document.getElementById("calendarYear");
  for (let y = range.first.getFullYear(); y <= range.last.getFullYear(); y++) year.appendChild(new Option(String(y), String(y)));
  year.addEventListener("change", () => {
    const anchor = viewAnchor || today;
    const lastDay = new Date(Number(year.value), anchor.getMonth() + 1, 0).getDate();
    moveCalendar(new Date(Number(year.value), anchor.getMonth(), Math.min(anchor.getDate(), lastDay)));
  });
  document.getElementById("zoomPick")?.append(window.CalendarLook.zoomPicker());
  document.getElementById("marksKey")?.append(window.CalendarLook.marksKey());
  wireListMode();
  renderCalendarNav();
}

// The header's month and year (the month of the day the calendar was moved to, or today's), and which of its buttons
// can still go further
function renderCalendarNav() {
  const month = document.getElementById("calendarMonth");
  if (!month) return;
  const range = calendarRange();
  const anchor = viewAnchor || today;
  month.value = String(anchor.getMonth());
  document.getElementById("calendarYear").value = String(anchor.getFullYear());
  document.getElementById("calendarPrev").disabled = new Date(anchor.getFullYear(), anchor.getMonth(), 0) < range.first;
  document.getElementById("calendarNext").disabled = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1) > range.last;
  document.getElementById("calendarToday").classList.toggle("isCurrent", showsOwnWeeks());
}

//#endregion

// =====================================================================
// #region LIST MODE (the days showing as one list)
// =====================================================================
// The List Mode switch over the calendar turns its days into one list that scrolls, in place of the table: each of the
// five weeks' days, with its In Bank and its entries (the budget's, the calendar's, or both, as the buttons at the left
// pick, like the table), and a + for a new entry on it. Tapping an entry opens it, like on a zoomed day, and the day's
// In Bank sets it on the budget's own days. Kept in this browser (LIST_MODE_KEY, Layout.js DEVICE_SETTINGS). The table
// is still drawn under it (hidden), since the ‹ and › of an entry's window step through its days.

const LIST_MODE_KEY = "prismal_list_mode";
const FULL_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let listScrollTo = "today"; // Once the list is drawn: "today" scrolls to today (or the top), null leaves it where it was

const listModeOn = () => {
  try { return localStorage.getItem(LIST_MODE_KEY) === "1"; } catch (e) { return false; }
};

function wireListMode() {
  const toggle = document.getElementById("listModeSwitch");
  const list = document.getElementById("calendarList");
  if (!toggle || !list) return;
  toggle.checked = listModeOn();
  toggle.addEventListener("change", () => {
    try {
      if (toggle.checked) localStorage.setItem(LIST_MODE_KEY, "1");
      else localStorage.removeItem(LIST_MODE_KEY);
    } catch (e) {}
    if (activeEditCell) closeZoomedDay(true);
    listScrollTo = "today";
    renderCalendarList();
  });
  list.addEventListener("click", (event) => {
    const dayEl = event.target.closest(".listDay");
    if (!dayEl) return;
    const date = createSafeMidnight(dayEl.dataset.date, true);
    // (Tap To Add: a tapped day goes on New Entry's More Start Days instead)
    if (BudgetUI.tapAddActive()) return BudgetUI.pickDate(date, dayEl);
    const add = event.target.closest(".listDayAdd");
    if (add) return BudgetUI.openNewEntry(add, { date });
    const eventLine = event.target.closest(".fractalEvent");
    if (eventLine) return window.Fractals.openLine(eventLine);
    const lineEl = event.target.closest(".lineEntry, .lineInBank");
    const day = lineEl ? budgetDayAt(date) : null;
    if (!day) return;
    if (lineEl.classList.contains("lineInBank")) {
      if (day.kind === "calendar") BudgetUI.openInBankOptions(lineEl, day.date);
      return;
    }
    const lineIndex = Number(lineEl.dataset.line);
    const line = String(day.text).split("\n")[lineIndex];
    if (line) BudgetUI.openEntryOptions(lineEl, line, day.date, { lineIndex, inHistory: day.kind === "history" });
  });
  // (An entry held down or right-clicked: its quick menu)
  BudgetUI.wireQuickMenus(list, ".lineEntry, .fractalEvent", (target, point) => {
    if (target.classList.contains("fractalEvent")) return window.Fractals?.quickMenu(target, point);
    const dayEl = target.closest(".listDay");
    const day = dayEl ? budgetDayAt(createSafeMidnight(dayEl.dataset.date, true)) : null;
    const lineIndex = Number(target.dataset.line);
    const line = day ? String(day.text).split("\n")[lineIndex] : "";
    if (line) BudgetUI.entryQuickMenu(target, line, day.date, { lineIndex, inHistory: day.kind === "history", point });
  });
}

// The list, when List Mode is on (the table otherwise)
function renderCalendarList() {
  const list = document.getElementById("calendarList");
  const table = document.querySelector(".calendarCard .elastic-table:not(.guestDays)");
  if (!list || !table) return;
  const on = listModeOn();
  list.hidden = !on;
  table.hidden = on;
  document.querySelector(".calendarCard")?.classList.toggle("isListMode", on);
  if (!on) {
    list.replaceChildren();
    return;
  }
  const mode = window.Fractals.view();
  const kept = list.scrollTop;
  const fragment = document.createDocumentFragment();
  let todayEl = null;
  for (let index = 0; index < CALENDAR_DAYS; index++) {
    const date = dayAt(index);
    const day = budgetDayAt(date) || { date, text: formatToMMDD(date), kind: "blank" };
    const section = BudgetUI.element("section", "listDay");
    section.dataset.date = formatToMMDDYYYY(date);
    markDay(section, date, day.text);
    if (date.getTime() === today.getTime()) todayEl = section;

    const head = BudgetUI.element("div", "listDayHead");
    const name = BudgetUI.element("h3", "listDayName");
    name.append(BudgetUI.element("span", "listWeekday", FULL_WEEKDAYS[date.getDay()]), " ",
      BudgetUI.noTranslate(BudgetUI.element("span", "", showDayInYear(date))));
    const add = BudgetUI.element("button", "listDayAdd", "+");
    add.type = "button";
    add.setAttribute("aria-label", `New entry on ${FULL_WEEKDAYS[date.getDay()]} ${showDate(date)}`);
    head.append(name, add);
    section.append(head);

    let shown = 0;
    String(shownDayText(day.text, date)).split("\n").forEach((line, l) => {
      if (l === 0 || !line.trim() || isAfterCalendarLine(line)) return;
      const el = BudgetUI.renderDayLine(line, l, date);
      const shownLine = el.querySelector(".lineEntry") || el;
      if (shownLine.classList.contains("lineEntry") || (shownLine.classList.contains("lineInBank") && day.kind === "calendar")) {
        shownLine.tabIndex = 0;
        shownLine.setAttribute("role", "button");
      }
      section.append(el);
      if (mode !== "calendar") shown++;
    });
    const events = window.Fractals.listLines(date);
    section.append(...events);
    shown += events.length;
    if (shown === 0) section.append(BudgetUI.element("p", "listDayEmpty", "Nothing on this day"));
    fragment.append(section);
  }
  list.replaceChildren(fragment);
  if (listScrollTo === "today") list.scrollTop = todayEl ? todayEl.offsetTop - list.firstElementChild.offsetTop : 0;
  else list.scrollTop = kept;
  listScrollTo = null;
}

//#endregion

// =====================================================================
// #region QUICK CALENDAR ENTRIES TO ADD (from other devices' Quick Calendar icons)
// =====================================================================
// A calendar entry made with a Quick Calendar icon joins the calendar by itself on the device that made the icon. From
// any other device's icon it waits here, with Add (it goes on the calendar) and Delete (it's gone, never added), and Add
// All at the top when more than one is waiting.

let calendarWaitingBusy = false; // Add All is adding them, one at a time

// The open budget's waiting calendar entries and meals (a meal waits for the budget its icon was made in)
function calendarWaitingNow() {
  const calendar = window.Fractals.data();
  return calendar ? calendar.waiting.filter(item => !item.meal || (budgetInfo && item.budget === budgetInfo.id)) : [];
}

// Add one waiting entry or meal (resolves { ok, message, capped }): a meal goes into the budget's Meals first (Kitchen.js),
// then leaves the queue; an entry goes on the calendar. capped: the API held it back for its caps against bot accounts.
async function addCalendarWaiting(waiting) {
  if (waiting.meal) {
    const took = await window.Kitchen.takeWaitingMeals([waiting]);
    if (!took.ok) return { ok: false, message: took.message || "That didn't work. Please try again." };
  }
  const result = await window.Fractals.change("waiting", { id: waiting.id, add: !waiting.meal });
  if (!result.ok) return { ok: false, capped: !!(result.data && result.data.capped), message: window.Fractals.problem(result, "That didn't work. Please try again.") };
  if (result.data.error) return { ok: false, message: result.data.error };
  return { ok: true };
}

// Add All adds each waiting entry and meal in turn, then says how many went in (and the first that couldn't). One the
// API held back for its caps against bot accounts stops it there: the rest stay waiting.
function wireCalendarWaiting() {
  document.getElementById("calendarWaitingAll")?.addEventListener("click", async () => {
    if (calendarWaitingBusy) return;
    calendarWaitingBusy = true;
    renderCalendarWaiting();
    let added = 0;
    let firstProblem = null;
    for (const waiting of calendarWaitingNow()) {
      const result = await addCalendarWaiting(waiting);
      if (result.ok) added++;
      else if (!firstProblem) firstProblem = `${waiting.meal ? waiting.meal.title : waiting.event.title}: ${result.message}`;
      if (result.capped) break;
    }
    calendarWaitingBusy = false;
    renderCalendarWaiting();
    if (added > 0) BudgetUI.showToast(`Added ${added} calendar ${added === 1 ? "entry" : "entries"}.`);
    if (firstProblem) BudgetUI.showToast(`Couldn't add ${firstProblem}`, true);
  });
}

// A meal a Quick Calendar icon queued is for the budget the icon was made in: it waits for that budget to open (here, it
// joins by itself on the device that made the icon: takeOwnWaitingMeals)
function renderCalendarWaiting() {
  const card = document.getElementById("calendarWaiting");
  const list = document.getElementById("calendarWaitingList");
  if (!card || !list) return;
  const waiting = calendarWaitingNow();
  card.hidden = waiting.length === 0;
  list.replaceChildren(...waiting.map(calendarWaitingRow));
  const all = document.getElementById("calendarWaitingAll");
  if (all) {
    all.hidden = waiting.length < 2;
    all.disabled = calendarWaitingBusy;
  }
  takeOwnWaitingMeals();
}

let takingMeals = false;
// The meals this device's own icons queued for the open budget join its Meals by themselves (then leave the API's queue)
async function takeOwnWaitingMeals() {
  const calendar = window.Fractals.data();
  if (takingMeals || !calendar || !workspaceLoaded || !budgetInfo || !window.Kitchen) return;
  const own = new Set(window.Fractals.ownIcons());
  const mine = calendar.waiting.filter(item => item.meal && item.budget === budgetInfo.id && own.has(item.icon));
  if (mine.length === 0) return;
  takingMeals = true;
  const result = await window.Kitchen.takeWaitingMeals(mine);
  if (result.ok) {
    for (const item of mine) await window.Fractals.change("waiting", { id: item.id, add: false });
  }
  takingMeals = false;
}

// One waiting calendar entry or meal: its title over when it is, with Add and Delete (a meal's Add puts it in the budget's
// Meals, Kitchen.js)
function calendarWaitingRow(waiting) {
  const row = BudgetUI.element("li", "waitingItem");
  const text = BudgetUI.noTranslate(BudgetUI.element("span", "waitingText"));
  const title = waiting.meal ? waiting.meal.title : waiting.event.title;
  const when = waiting.meal ? `Meal, ${waiting.meal.repeat ? "from" : "on"} ${showDate(createSafeMidnight(waiting.meal.start, true))}` : window.Fractals.whenWords(waiting.event);
  text.append(BudgetUI.element("span", "waitingTitle", title), BudgetUI.element("span", "waitingDetails", when));
  const answer = async (add) => {
    if (calendarWaitingBusy) return;
    if (!add && !window.confirm(`Delete ${title}? It won't be added to your calendar.`)) return;
    row.querySelectorAll("button").forEach(control => { control.disabled = true; });
    if (add) {
      const added = await addCalendarWaiting(waiting);
      if (!added.ok) {
        row.querySelectorAll("button").forEach(control => { control.disabled = false; });
        return BudgetUI.showToast(added.message, true);
      }
    } else {
      const result = await window.Fractals.change("waiting", { id: waiting.id, add: false });
      if (!result.ok) return BudgetUI.showToast(window.Fractals.problem(result, "That didn't work. Please try again."), true);
      if (result.data.error) return BudgetUI.showToast(result.data.error, true);
    }
    BudgetUI.showToast(`${add ? "Added" : "Deleted"} ${title}.`);
  };
  const add = BudgetUI.element("button", "budgetButton primary waitingAdd", "Add");
  add.type = "button";
  add.setAttribute("aria-label", `Add ${title}`);
  add.addEventListener("click", () => answer(true));
  const remove = BudgetUI.element("button", "budgetButton danger waitingDelete", "Delete");
  remove.type = "button";
  remove.setAttribute("aria-label", `Delete ${title}`);
  remove.addEventListener("click", () => answer(false));
  row.append(text, add, remove);
  return row;
}

//#endregion

// =====================================================================
// #region ONE ENTRY AFTER ANOTHER (an entry's window: its ‹ and ›, and swiping it)
// =====================================================================
// An entry's window (a budget entry's options, or a calendar entry's) moves on to the entry before it or after it, in
// the order they show: a day's budget entries, then its calendar entries, then the next day's (whichever the calendar is
// showing). The day of the entry it moves to opens under it.

// A day's entries in the order they show: [{ kind: "budget", date, line, lineIndex, inHistory } | { kind: "event",
// date, event, day (the day that occurrence starts, in its own time zone) }]
function entriesInOrder(date) {
  const entries = [];
  const mode = window.Fractals.view();
  const day = mode === "calendar" ? null : budgetDayAt(date);
  if (day && day.kind !== "blank") {
    String(day.text).split("\n").forEach((line, lineIndex) => {
      if (lineIndex === 0 || !line.trim() || isAfterCalendarLine(line)) return;
      const parsed = readLine(line);
      if (!parsed.blank && !parsed.system) entries.push({ kind: "budget", date, line, lineIndex, inHistory: day.kind === "history" });
    });
  }
  if (mode !== "budget") {
    // (Not the mark a deleted or moved day leaves, which has no window of its own)
    for (const part of window.Fractals.eventsOn(date)) if (!part.gone) entries.push({ kind: "event", date, event: part.event, day: part.zoneDay || part.day });
  }
  return entries;
}

// Is this the entry a window was opened for?
function isOpenEntry(entry, opened) {
  if (entry.kind !== opened.kind) return false;
  return entry.kind === "budget" ? entry.line === opened.line : entry.event.id === opened.id && entry.day === opened.day;
}

// Move from the entry a window is open for to the one before it (step -1) or after it (1), across days
function stepEntry(opened, step) {
  const range = calendarRange();
  let date = activeEditCell && dayTime(activeEditCell) !== null ? new Date(dayTime(activeEditCell)) : opened.kind === "budget" ? opened.date : createSafeMidnight(opened.day);
  let entries = entriesInOrder(date);
  let index = entries.findIndex(entry => isOpenEntry(entry, opened));
  if (index === -1) index = step > 0 ? -1 : entries.length;
  index += step;
  for (let tries = 0; index < 0 || index >= entries.length; tries++) {
    date = addDays(date, step);
    if (tries > 400 || date < range.first || date > range.last) return BudgetUI.showToast(`That's the ${step > 0 ? "last" : "first"} entry for a while.`);
    entries = entriesInOrder(date);
    index = step > 0 ? 0 : entries.length - 1;
  }
  const next = entries[index];
  BudgetUI.closeAllPanels(true);
  // (In List Mode the table is put away, so no day zooms: the window opens from the day in the list, or the list itself
  // for a day past the weeks it shows)
  const listing = listModeOn();
  if (!listing && (!activeEditCell || dayTime(activeEditCell) !== next.date.getTime())) zoomBudgetDay(next.date);
  const cell = listing
    ? document.querySelector(`#calendarList .listDay[data-date="${formatToMMDDYYYY(next.date)}"]`) || document.getElementById("calendarList")
    : activeEditCell;
  const shown = (node) => node.getClientRects().length > 0;
  if (next.kind === "budget") {
    const lineEl = cell ? [...cell.querySelectorAll(".lineEntry")].find(node => Number(node.dataset.line) === next.lineIndex) : null;
    BudgetUI.openEntryOptions(lineEl || cell, next.line, next.date, { lineIndex: next.lineIndex, inHistory: next.inHistory });
  } else {
    const node = cell ? [...cell.querySelectorAll(".fractalEvent")].find(found => found.dataset.event === next.event.id && shown(found)) : null;
    window.Fractals.openEvent(node || cell, next.event, next.day);
  }
}

document.addEventListener("entry:opened", (event) => {
  const opened = event.detail;
  if (opened && opened.panel) window.Fractals.addSteps(opened.panel, (step) => stepEntry(opened, step));
});

//#endregion

// =====================================================================
// #region INFO ROW (lowest in bank, Bob)
// =====================================================================

function renderInfoRow() {
  fillShownAccountPickers();
  renderLowestCard();

  const bob = document.getElementById("bobMessage");
  if (bob) bob.textContent = bobMessage;
  queueBobWarnings();
}

// The Lowest card follows the five weeks showing: the lowest In Bank on the days showing ("Lowest between 11/23 and
// 12/27", from today on while today is one of them, since the days before it already happened), and under it the days
// after them through Look Ahead's stretch past them (LOWEST'S LOOK AHEAD in Process Budget.js): the day In Bank is lowest
// in them, how low, and In Bank on their last day, named by their dates ("From 12/28 to 02/28"). With an Equity account
// picked for In Bank, that account's (SHOWN ACCOUNT). Red below $0, and the whole card turns red when any of its amounts
// is below $0. A number with nothing to go on (days before the budget's History starts) is "---". Moving the calendar
// draws it again (moveCalendar).
function renderLowestCard() {
  const lowest = document.getElementById("lowestAmount");
  const label = document.getElementById("lowestLabel");
  const box = document.getElementById("afterCalendar");
  if (!lowest || !label || !box) return;
  const first = dayAt(0);
  const last = lastDayShown();
  const from = first < today && last >= today ? today : first;
  const name = shownAccountName();
  // (The days after the five weeks are asked for first: they reach further, so one projection has both)
  const ahead = lookAhead();
  const afterStart = addDays(last, 1);
  const afterEnd = ahead.unit === "months" ? addMonths(last, ahead.count) : addDays(last, ahead.count * (ahead.unit === "weeks" ? 7 : 1));
  const after = lowestBetween(afterStart, afterEnd);
  const shown = lowestBetween(from, last);
  const lowestAmount = shown.lowest ? shown.lowest.amount : 0;
  Moves.count(lowest, shown.lowest ? lowestAmount : null, moneyOrNone);
  lowest.classList.toggle("negative", lowestAmount < 0);
  // (The day it's lowest on, under it)
  const lowestDay = document.getElementById("lowestDay");
  if (lowestDay) {
    lowestDay.textContent = shown.lowest ? `On ${showDay(shown.lowest.date)}` : "";
    lowestDay.hidden = !shown.lowest;
  }
  label.textContent = `Lowest${name ? ` in ${name}` : ""} between ${showDay(from)} and ${showDay(last)}`;

  // The days after the five weeks showing, through as far past them as Look Ahead goes
  document.getElementById("afterSpan").textContent = `From ${showDay(afterStart)} to ${showDay(afterEnd)}`;
  document.getElementById("afterLastDay").textContent = `On ${showDay(afterEnd)}`;
  document.getElementById("lookAheadWords").textContent = lookAheadWords();
  document.getElementById("afterLowestDay").textContent = after.lowest ? `Lowest is on ${showDay(after.lowest.date)}` : "Lowest is on ---";
  const show = (id, amount) => {
    const el = document.getElementById(id);
    el.textContent = amount === null || amount === undefined ? "---" : formatMoney(amount);
    el.classList.toggle("negative", typeof amount === "number" && amount < 0);
  };
  show("afterLowest", after.lowest ? after.lowest.amount : null);
  show("afterLastAmount", after.last);
  box.hidden = !after.lowest && (after.last === null || after.last === undefined);
  const belowZero = lowestAmount < 0 || (after.lowest && after.lowest.amount < 0) || (typeof after.last === "number" && after.last < 0);
  box.closest(".lowestCard")?.classList.toggle("isNegative", !!belowZero);
  renderFigures(shown.lowest, name);
}

const moneyOrNone = (amount) => (amount === null ? "---" : formatMoney(amount));

// The bar's two figures: In Bank at the end of today, and the lowest it gets on the days showing with the day it's on (or
// the picked account's). A tap on the first one sets In Bank, and on the second opens the Lowest window.
function renderFigures(lowest, account) {
  const figure = (id, label, amount, isLow) => {
    const button = document.getElementById(id);
    if (!button) return;
    document.getElementById(`${id}Label`).textContent = label;
    Moves.count(document.getElementById(`${id}Amount`), amount, moneyOrNone);
    button.classList.toggle("low", isLow);
  };
  const day = budgetDayAt(today);
  const now = day ? (account ? shownBalanceOn(today) : readInBank(day.text)) : null;
  figure("bankFigure", `${account || "In Bank"} today`, now, now !== null && now < 0);
  figure("lowestFigure", lowest ? `Lowest, ${showDay(lowest.date)}` : "Lowest", lowest ? lowest.amount : null, !!lowest && lowest.amount < 0);
}

function wireFigures() {
  document.getElementById("bankFigure")?.addEventListener("click", (event) => {
    if (shownAccountName()) zoomBudgetDay(today); // (In Bank is set, and an account's balance has its own page)
    else BudgetUI.openInBankOptions(event.currentTarget, today);
  });
}

// The Menu's and Settings' Quick Budget and Quick Calendar links (/#quickEntryButton, #quickCalendarButton) open the
// windows that make the icons (Classic has a button for each on Home too)
function openLinkedSetup() {
  const setup = { "#quickEntryButton": openQuickEntrySetup, "#quickCalendarButton": openQuickCalendarSetup }[location.hash];
  if (!setup) return;
  const button = document.querySelector(location.hash);
  try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) {}
  whenPageIn(() => setup(button || document.getElementById("viewButton")));
}

// What In Bank shows (SHOWN ACCOUNT in Process Budget.js): Default, or one of the Equity accounts, picked over the calendar
// or on the Lowest card (one choice, so the two always match). They show once the budget has an Equity account.
function fillShownAccountPickers() {
  const names = accountRows().map(account => account.name);
  const picked = shownAccountName();
  for (const select of document.querySelectorAll(".shownAccountPick")) {
    const prefix = select.id === "lowestAccount" ? "Shows" : "In Bank";
    select.replaceChildren(new Option(`${prefix}: Default`, ""), ...names.map(name => new Option(`${prefix}: ${name}`, name)));
    select.value = picked;
    select.hidden = names.length === 0;
    BudgetUI.noTranslate(select);
  }
}

// Either list picks for this budget on this device, and Home draws again with it (so does a pick on Bob's page)
function wireShownAccount() {
  for (const select of document.querySelectorAll(".shownAccountPick")) {
    select.addEventListener("change", () => setShownAccount(select.value));
  }
  document.addEventListener("shownaccount:changed", () => {
    if (workspaceLoaded) renderHome();
  });
}

// Look Ahead (on the Lowest card): how far past the calendar Lowest counts, in days, weeks, or months (2 months to
// start). It's this device's own (each device can look its own way), and Quick Budget on this device follows it.
function openLookAheadPanel(origin) {
  BudgetUI.openPanel({
    origin,
    size: "small",
    title: "Look Ahead",
    help: "lowest",
    build(form, panel) {
      const ahead = lookAhead();
      const count = BudgetUI.element("input", "frequencyCount");
      count.type = "text";
      count.inputMode = "numeric";
      count.value = String(ahead.count);
      count.setAttribute("aria-label", "How far past the calendar");
      const unit = BudgetUI.element("select", "selectInput frequencyUnit");
      unit.append(new Option("days", "days"), new Option("weeks", "weeks"), new Option("months", "months"));
      unit.value = ahead.unit;
      unit.setAttribute("aria-label", "Days, weeks, or months");
      const row = BudgetUI.element("div", "frequencyRow");
      row.append(count, unit);
      const field = BudgetUI.field("Past the calendar", row, { hint: "How far past the calendar's five weeks Lowest looks: 2 months to start. Here, the Lowest card looks that far past the five weeks showing; Bob and Quick Budget look that far past this week's five. Up to 12 months, 52 weeks, or 366 days. It's this device's own." });
      form.append(field, BudgetUI.buttonRow([
        { label: "Save", kind: "primary", type: "submit" },
        { label: "Cancel", onClick: () => panel.close() }
      ]));
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        panel.setError("");
        panel.setBusy(true);
        const result = await setLookAhead(count.value.trim(), unit.value);
        panel.setBusy(false);
        if (!result.ok) return panel.setError(result.message || "That didn't work. Please try again.");
        panel.close();
        BudgetUI.warnIfUnsaved(result);
      });
    }
  });
}

//#endregion

// =====================================================================
// #region BOB'S WARNINGS (his cards with their Warnings switch on, from Bob Page.js)
// =====================================================================
// What Bob's cards say when they need a look (bobWarnings in Bob Page.js, for each card that's on with its Warnings on)
// shows on his card, which moves over the calendar while there's one. Okay puts them away (and the card back under the
// calendar) for the rest of the day, on this device (okayBobWarnings), and a warning that says something new shows again.
// Each one has a link to its card on Bob's page. They're worked out a moment after the page draws, so the
// calendar never waits on them.

let bobWarningsQueued = false;
let bobWarningsDrawn = false; // (Once a page: the first time, nobody has seen the calendar where it was)
let shownWarnings = []; // The warnings showing, for Okay

// Okay on his card
function wireBobWarnings() {
  document.getElementById("bobOkay")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    const result = okayBobWarnings(shownWarnings.map(bobWarningMark));
    button.disabled = false;
    if (!result.ok) BudgetUI.showToast(result.message || "That didn't work. Please try again.", true);
    else renderBobWarnings();
  });
}

// Work them out once the page has drawn (again after each change), what a tap just started has said it's done (a window
// closing, a day zooming: their animations' own finished messages, Layout.js; the water and In Bank's count: Moves.js),
// and nothing else is happening: with goals and Equity accounts they work the budget out years ahead, which on a slow
// device would hold those up. Changes made while they wait are worked out with them, once. The first time they only wait for
// the page to draw: a warning moves the calendar down, and it has to do that before anyone reaches for a day.
function queueBobWarnings() {
  if (bobWarningsQueued) return;
  bobWarningsQueued = true;
  const run = () => {
    bobWarningsQueued = false;
    renderBobWarnings();
  };
  if (!bobWarningsDrawn) {
    afterNextPaint().then(run);
    return;
  }
  const settled = new Promise(done => Moves.whenSettled(done)); // (The water fills once the page is in place)
  settled.then(() => afterNextPaint()).then(() => whenAnimationsDone(document)).then(() => Moves.whenStill()).then(() => {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 1500 });
    else run();
  });
}

// His card's warnings, and where the card goes (over the calendar while there's one)
function renderBobWarnings() {
  const card = document.getElementById("bobCard");
  const box = document.getElementById("bobWarnings");
  const above = document.getElementById("bobAbove");
  const row = document.querySelector(".infoRow");
  if (!card || !box || !above || !row || !workspaceLoaded) return;
  // (Each one okayed today stays away; one that says something new shows again)
  const warnings = typeof bobWarnings === "function" ? bobWarnings().filter(warning => !bobWarningOkayed(warning)) : [];
  shownWarnings = warnings;
  const list = document.getElementById("bobWarningList");
  list.replaceChildren(...warnings.map(warning => {
    const item = BudgetUI.element("li", "bobHighlight isWarning");
    item.append(BudgetUI.element("strong", "", `${warning.title}: `), warning.text, " ");
    // (Its card on Bob's page, opened in its window)
    const link = BudgetUI.element("a", "bobWarningLink", "See it ›");
    link.href = `/menu/bob.html?card=${encodeURIComponent(warning.id)}`;
    link.setAttribute("aria-label", `See ${warning.title} on Bob's page`);
    item.append(link);
    return item;
  }));
  // Over the calendar while there's one, and back in its place (last in the row) after: what's under it glides over
  const place = warnings.length > 0 ? above : row;
  const change = () => {
    box.hidden = warnings.length === 0;
    card.classList.toggle("isWarning", warnings.length > 0);
    row.classList.toggle("bobAway", warnings.length > 0);
    if (card.parentElement !== place) place.appendChild(card);
  };
  const first = !bobWarningsDrawn;
  bobWarningsDrawn = true;
  if (first || card.parentElement === place) return change();
  Moves.glide(() => Moves.below(above), change);
  Moves.play(card, [{ opacity: 0 }, { opacity: 1 }]);
}

//#endregion

// =====================================================================
// #region ENTRY PANELS
// =====================================================================

// (New Entry is BudgetUI.openNewEntry: a zoomed day's + opens it too)

// What a new icon looks like comes first (Quick Icon.js's window for its picture, starting from the kind's own, so Next
// keeps it as it is), then what the icon can do, which makes it with that look
function customizeNewIcon(origin, kind, title, next) {
  QuickIcon.openEditor({
    origin,
    kind,
    title,
    saveLabel: "Next",
    intro: "First, how the icon looks on your home screen. Tap Next to keep this one, or pick its picture and colors. A phone keeps the picture an icon is added with, so for another one later, make a new icon.",
    onSave: (look) => {
      next(look);
      return { ok: true, keepOpen: true }; // (The next window takes this one's place)
    }
  });
}

// Quick Budget Icon: its look, then a key (only while signed in) with that look, and the Quick Budget page opened with it
// in the link, ready to add to the home screen. The icon then opens that New Entry form with no login. The key can only
// add entries (they join the budget the next time it opens), and stops working when the password changes.
function openQuickEntrySetup(origin) {
  customizeNewIcon(origin, "quick", "Quick Budget Icon", (look) => showQuickEntrySetup(origin, look));
}

// Its second window: what the icon does and who can use it, then Set It Up makes its key, with the look picked first
function showQuickEntrySetup(origin, look) {
  BudgetUI.openPanel({
    origin,
    size: "large",
    title: "Quick Budget Icon",
    build(form, panel) {
      const text = (line) => BudgetUI.element("p", "panelText", line);
      // (An account with more than one budget hears which one the icon adds to)
      const named = budgetInfo && (budgetInfo.shared || !budgetInfo.owned || !budgetInfo.first) ? ` It adds to this budget, ${budgetInfo.name}.` : "";
      form.append(
        text(`Put an icon on your phone's home screen that opens a New Entry form, with no login needed.${named}`),
        text("The icon can only add entries. Besides In Bank today and the lowest it gets, it never sees your budget, just your Equity accounts and their balances (so you can pick one) and your prisms (entries you save there to fill in quickly). Its entries show up here the next time you open Prismal Planning (and until then, its own Undo can take one back). If your password changes, you turn icons off in Settings, or this budget is deleted or stops being shared with you, it stops working."),
        text("The next page shows how to add it to your home screen on your phone (iPhone, Samsung, Pixel, OnePlus, and more), and its Help shows how to open it from an iPhone's Lock Screen or check In Bank on an Apple Watch. Use your browser itself, not Prismal Planning opened inside another app (like Gmail or Instagram)."),
        BudgetUI.buttonRow([
          { label: "Set It Up", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ])
      );

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        panel.setError("");
        panel.setBusy(true);
        const result = await budgetApi("/api/quick/key", { look });
        if (!result.ok || !result.data || !result.data.key) {
          panel.setBusy(false);
          panel.setError(result.status === 0 ? "Couldn't reach the server. Please try again." : "Couldn't set it up. Please try again.");
          return;
        }
        // (This device's own icon: its entries are added as soon as the budget opens here, see holdQuickEntries)
        await rememberQuickIcon(result.data.key);
        Limits.nearNext("quickIcons", result.data.icons);
        const url = `/quick.html?key=${encodeURIComponent(result.data.key)}&setup=1`;
        if (typeof window.transitionTo === "function") window.transitionTo(url);
        else window.location.href = url;
      });
    }
  });
}

// Quick Calendar Icon: its look (a calendar, to start), then a key (only while signed in) with that look, and the Quick
// Calendar page opened with it in the link, ready to add to the home screen. The icon then opens the calendar with no
// login: it shows the calendar's entries and adds new ones, which join the calendar the next time Prismal Planning opens
// on this device (or from Home's card on another).
function openQuickCalendarSetup(origin) {
  customizeNewIcon(origin, "calendar", "Quick Calendar Icon", (look) => showQuickCalendarSetup(origin, look));
}

// Its second window: what the icon does, then Set It Up makes its key, with the look picked first
function showQuickCalendarSetup(origin, look) {
  BudgetUI.openPanel({
    origin,
    size: "large",
    title: "Quick Calendar Icon",
    build(form, panel) {
      const text = (line) => BudgetUI.element("p", "panelText", line);
      form.append(
        text("Put an icon on your phone's home screen that opens your calendar, with no login needed."),
        text("The icon shows your calendar's entries (every Calendar Fractal, and the entries shared with you) and can add new ones. It never sees your budget. What it adds shows up here the next time you open Prismal Planning (and until then, the icon can still change one or take it back). If your password changes, or you turn icons off in Settings, it stops working."),
        text("Anyone holding the phone can open it, so only make one on a phone you keep locked."),
        BudgetUI.buttonRow([
          { label: "Set It Up", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ])
      );

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        panel.setError("");
        panel.setBusy(true);
        const result = await window.Fractals.call("/api/fractals/key", { look });
        if (!result.ok || !result.data || !result.data.key) {
          panel.setBusy(false);
          panel.setError(result.status === 0 ? "Couldn't reach the server. Please try again." : "Couldn't set it up. Please try again.");
          return;
        }
        // (This device's own icon: its entries join the calendar as soon as it loads here)
        await window.Fractals.rememberIcon(result.data.key);
        Limits.nearNext("calendarIcons", result.data.icons);
        const url = `/quickcal.html?key=${encodeURIComponent(result.data.key)}&setup=1`;
        if (typeof window.transitionTo === "function") window.transitionTo(url);
        else window.location.href = url;
      });
    }
  });
}

//#endregion
