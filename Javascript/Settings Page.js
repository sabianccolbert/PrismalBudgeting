// Settings Page: the calendar's links (Fractals.js draws the card: a private link for every Calendar Fractal, and one
// for each). Reminders, in one card: how they come (push notifications on this device, see Notifications.js, and a
// calendar link for Google or Apple Calendar, both optional), then, while either is on, What Gets A Reminder: a switch
// for each kind, the reminder time, and with more than one budget, which one they're about. Which days get a reminder
// comes from that budget (buildReminderPlan in Process Budget.js); the API sends and serves them.
// Then the account: the email (change it, which needs the password, and verify it) and other emails (each confirmed by
// a link; they sign in too, and their spreadsheets can be connected), the birth date (18 or older: fix one typed
// wrong), and the password (change it, or email a reset link); passkeys (Face ID, Touch ID, Windows Hello: add or
// remove them, and turn passkey sign-in on or off; see Passkeys.js); signed-in devices (turn off Quick Budget icons, or
// their balances, and Sign Out Everywhere); your data and privacy (Download My Data, analytics on or off for this
// device); and deleting the account (needs the password). Emails go out through Resend (see account.js in the API).
// This device's own choices (the theme, with Custom's window to make one's own; the date format; music and sound effects;
// and Reduced Motion) work without the server. Connecting Apple,
// Google, or Microsoft is on standby (see APPLE, GOOGLE, AND MICROSOFT).

// =====================================================================
// #region SETUP
// =====================================================================

let reminderSettings = null; // From the API: { time, timezone, calendarUrl, push: { available, publicKey, devices } }
let pushSubscription = null; // This device's push subscription, while push is on here
let timeSaveTimer = null;
let account = null;          // From the API: { username, email, emailVerified, birthdate, age, canEmail (emails are set up), quickIcons, snapshotIcons, listIcons, quickBalances, quickcalEdit }
let otherEmails = null;      // From the API: [{ email, verified }], the account's other emails (null until they load)
let passkeyInfo = null;      // From the API: { on, userHandle, passkeys: [{ id, name, site, synced, createdAt, lastUsedAt }] }
let passkeyLoadStatus = 0;   // The list's HTTP status, when it didn't load (404: the API doesn't have passkeys yet)
let passkeyAdd = null;       // { options, at }: a password-checked challenge, kept so trying again starts right away
let outsideKeys = null;      // From the API: [{ id, name, access, budget, madeAt, lastUsedAt }], outside apps' keys (null until they load)
let outsideLoadStatus = 0;   // The keys' HTTP status, when they didn't load
// On standby (APPLE, GOOGLE, AND MICROSOFT):
// let signIns = null;       // From the API: { providers: [{ id, name }], connected: [{ provider, name, email, since }], hasPassword, passkeys }

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// A Custom theme's five colors, and its other choices (THEME)
const CUSTOM_COLORS = [
  { part: "background", label: "Background" },
  { part: "cards", label: "Cards" },
  { part: "words", label: "Words" },
  { part: "glow", label: "Glow" },
  { part: "chosen", label: "Chosen" }
];
const CUSTOM_PARTS = [
  { part: "corners", label: "Corners", options: [["theme", "The theme's"], ["small", "Small"], ["sharp", "Sharp"]] },
  { part: "font", label: "Font", options: [["theme", "The theme's"], ["prismal", "Prismal's"], ["plain", "Plain"], ["sharp", "Sharp"], ["rounded", "Rounded"], ["digital", "Digital"]] },
  { part: "stars", label: "Stars", options: [["theme", "The theme's"], ["stars", "Stars"], ["dots", "Dots"], ["embers", "Embers and bats"], ["elements", "Elements"], ["bubbles", "Bubbles"],
    ["leaves", "Leaves"], ["snow", "Snow"], ["ornaments", "Ornaments"], ["flowers", "Flowers"], ["pixels", "Pixels"], ["hearts", "Hearts"], ["clovers", "Clovers"], ["eggs", "Eggs"], ["gears", "Gears"]] },
  { part: "icons", label: "Icons", options: [["theme", "The theme's"], ["gray", "Gray"], ["glowing", "Glowing"]] }
];
const PUSH_BLOCKED_TEXT = "Notifications are blocked for this site. Allow them in your browser's site settings, then come back here to turn them on.";
// Budgets.js's list ({ current, budgets, invitations }), once it's in (see loadBudgets). Up here, before loadBudgets runs
// below: Firefox refused to set it from there while its declaration further down hadn't been reached yet.
let budgetList = null;
// The account's Custom themes ([{ id, name, base, colors..., choices... }]), null until it loads (THEMES, below)
let accountThemes = null;
let themesDrawn = null;       // The Custom themes the Theme card's buttons were last drawn with (drawThemeChoices)

wireDateFormat(); // This device's choices, so they work before (and without) the server
wireDeviceName();
wireTimeFormat();
wireThemes();
wireSounds();
wireMotion();
loadBudgets();
showQuickCalendarIcons();
// Updates: the version this page is (each update's list is in settings.html)
document.getElementById("updatesVersion").textContent = window.SITE_VERSION || "--";

window.workspaceReady.then(async (loaded) => {
  // Account settings don't need the budget, so they show even when it didn't load
  // (On standby: a fifth, budgetApi("/api/oauth/connected") as signInResult, see APPLE, GOOGLE, AND MICROSOFT)
  const [reminders, accountResult, passkeyResult, emailsResult, outsideResult] = await Promise.all([
    loaded ? budgetApi("/api/notify/settings") : null,
    budgetApi("/api/account"),
    budgetApi("/api/passkey/list"),
    budgetApi("/api/sheets/emails"),
    budgetApi("/api/outside")
  ]);
  const accountLoaded = accountResult.ok && !!accountResult.data?.username;
  if (accountLoaded) {
    account = accountResult.data;
    adoptDeviceTheme(account.themes);
    wireTabs(account.tabs);
    if (passkeyResult.ok && Array.isArray(passkeyResult.data?.passkeys)) passkeyInfo = passkeyResult.data;
    else passkeyLoadStatus = passkeyResult.status;
    if (emailsResult.ok && Array.isArray(emailsResult.data?.emails)) otherEmails = emailsResult.data.emails;
    if (outsideResult.ok && outsideResult.data && Array.isArray(outsideResult.data.keys)) outsideKeys = outsideResult.data.keys;
    else outsideLoadStatus = outsideResult.status;
    // if (signInResult.ok && signInResult.data) signIns = signInResult.data; (On standby)
    wireAccount();
    renderAccount();
    renderPasskeys();
    renderOutside();
    // renderSignIns(); (On standby)
    // Your Account, and the other groups' cards that need the account
    document.getElementById("accountView").hidden = false;
    document.querySelectorAll("[data-account]").forEach(CARD => { CARD.hidden = false; });
    // await signInReturn(); (On standby)
    // A link to a card (like Spreadsheets' to #email) goes to it once it's there
    if (location.hash === "#email") window.showSpot(document.getElementById("email"));
  }

  const remindersLoaded = !!reminders && reminders.ok && !!reminders.data?.push;
  const missing = [];
  if (!loaded) missing.push("your budget data");
  else if (!remindersLoaded) missing.push("your reminder settings");
  if (!accountLoaded) missing.push("your account settings");
  const status = document.getElementById("dataStatus");
  if (missing.length > 0) status.textContent = `Couldn't load ${missing.join(" or ")}. Please refresh to try again.`;
  else status.hidden = true;
  if (!remindersLoaded) return;

  reminderSettings = reminders.data;
  document.getElementById("settingsView").hidden = false;
  renderRecipesCard();

  wireReminderTime();
  renderReminderTime();
  renderReminderBudget();
  renderCalendarLink();
  renderPush();
  await refreshPushState();
});

//#endregion

// =====================================================================
// #region BUDGETS, AND QUICK CALENDAR ICONS
// =====================================================================

// The account's budgets, for the list of which one the reminders are about (the Budgets card itself is on the Budgets,
// Calendars & Spreadsheets page)
async function loadBudgets() {
  budgetList = await Budgets.list();
  document.addEventListener("budgets:changed", async () => {
    budgetList = await Budgets.list();
    renderReminderBudget();
    renderOutsideBudgets();
  });
  renderReminderBudget();
  renderOutsideBudgets();
}

// Home Screen Icons' line about Quick Calendar icons. It needs the server, so it shows once the calendar is in.
async function showQuickCalendarIcons() {
  const calendar = await window.Fractals.load();
  if (!calendar) return;
  renderQuickCalendarIcons();
  document.addEventListener("fractals:changed", renderQuickCalendarIcons);
}

// How many Quick Calendar icons work, with Turn Off Icons while there are any (every one stops working, and what they
// left waiting goes)
function renderQuickCalendarIcons() {
  const status = document.getElementById("quickCalendarStatus");
  const buttons = document.getElementById("quickCalendarButtons");
  const count = window.Fractals.data().icons || 0;
  status.hidden = false;
  buttons.replaceChildren();
  if (count === 0) {
    status.textContent = "Quick Calendar icons: none right now.";
    return;
  }
  status.textContent = `Quick Calendar icons: ${count} on home screens. Each one can see your calendar's entries and add new ones without signing in.`;
  buttons.append(settingsButton(count === 1 ? "Turn Off The Calendar Icon" : "Turn Off Calendar Icons", "danger", async (event) => {
    if (!window.confirm(`Turn off ${count === 1 ? "your Quick Calendar icon" : `all ${count} of your Quick Calendar icons`}? ${count === 1 ? "It stops" : "They stop"} working right away, and entries still waiting from ${count === 1 ? "it" : "them"} are deleted.`)) return;
    event.currentTarget.disabled = true;
    const result = await window.Fractals.change("keys/off", {});
    if (result.ok) BudgetUI.showToast(count === 1 ? "Your Quick Calendar icon is off." : "Your Quick Calendar icons are off.");
    else BudgetUI.showToast(window.Fractals.problem(result, "Couldn't turn off the icons. Please try again."), true);
  }));
}

// With more than one budget, which one the reminders are about (the account's first, until another is picked)
function renderReminderBudget() {
  const field = document.getElementById("reminderBudgetField");
  const select = document.getElementById("reminderBudget");
  if (!reminderSettings || !budgetList || budgetList.budgets.length < 2) {
    field.hidden = true;
    return;
  }
  const first = budgetList.budgets.find(budget => budget.owned && budget.first);
  const chosen = budgetList.budgets.find(budget => budget.id === reminderSettings.budget) || first;
  select.replaceChildren(...budgetList.budgets.map(budget => new Option(budget.owned ? budget.name : `${budget.name} (from ${budget.owner})`, String(budget.id))));
  if (chosen) select.value = String(chosen.id);
  if (!select.dataset.wired) {
    select.dataset.wired = "1";
    select.addEventListener("change", () => saveReminderBudget(Number(select.value)));
  }
  field.hidden = false;
}

// The reminders are about another budget now. Its days come from it: right away when it's the one open here, and
// otherwise the next time it's open (here, or anywhere it's shared).
async function saveReminderBudget(budgetId) {
  const select = document.getElementById("reminderBudget");
  const budget = budgetList && budgetList.budgets.find(item => item.id === budgetId);
  if (!budget) return renderReminderBudget();
  select.disabled = true;
  const result = await budgetApi("/api/notify/budget", { budget: budgetId });
  select.disabled = false;
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't change which budget the reminders are about. Please try again."), true);
    return renderReminderBudget();
  }
  reminderSettings = result.data;
  renderReminderBudget();
  if (budgetId === Budgets.id()) {
    queueReminderPlanSync(true);
    BudgetUI.showToast(`Reminders are about ${budget.name} now.`);
  } else {
    BudgetUI.showToast(`Reminders are about ${budget.name} now. They start the next time it's open, here or on any device.`);
  }
}

//#endregion

// =====================================================================
// #region REMINDER TIME
// =====================================================================

function wireReminderTime() {
  const input = document.getElementById("reminderTime");
  window.TimePicker?.attach(input, { label: "Reminder time", required: true }); // (The site's time picker: Dates.js)
  // A change comes as the time picker closes; saved a moment later, so one changed again right away saves once. (The page
  // knows it's waiting, so leaving meanwhile saves it first)
  let saved = null;
  input.addEventListener("change", () => {
    clearTimeout(timeSaveTimer);
    saved ??= changeWaits();
    timeSaveTimer = setTimeout(async () => {
      const done = saved;
      saved = null;
      await saveReminderTime(input.value);
      done();
    }, 700);
  });
}

// Save a new reminder time (with this device's time zone)
async function saveReminderTime(time) {
  if (time === reminderSettings.time) return;
  if (!TIME_PATTERN.test(time)) {
    BudgetUI.showToast(`Pick a time like ${showTimeOfDay("08:00")}.`, true);
    renderReminderTime();
    return;
  }
  const input = document.getElementById("reminderTime");
  input.disabled = true;
  const result = await budgetApi("/api/notify/settings", { time, timezone: currentTimeZone() });
  input.disabled = false;
  if (result.ok && result.data) {
    reminderSettings = result.data;
    BudgetUI.showToast(`Reminder time set to ${showTimeOfDay(time)}.`);
  } else {
    BudgetUI.showToast("Couldn't save the reminder time. Please try again.", true);
  }
  renderReminderTime();
}

// The reminder time, and the time zone it goes by
function renderReminderTime() {
  document.getElementById("reminderTime").value = reminderSettings.time;
  const zone = (reminderSettings.timezone || currentTimeZone()).replace(/_/g, " ");
  document.getElementById("timeZoneNote").textContent = `Time zone: ${zone}. Reminders go out within 5 minutes of this time.`;
}

// The Reminders card: a switch for each kind of reminder (REMINDER_KINDS), as the account has them (the API keeps them:
// entries' reminders are on to start, the rest off). A switch saves as soon as it's flipped, and goes back when that
// couldn't save.
const REMINDER_KINDS = [
  { key: "entries", label: "🔔 Entry reminders", detail: "An entry you set a reminder on (Remind me, in New Entry or its options): that many days before it" },
  { key: "negative", label: "⛔️ In Bank below $0", detail: "A day In Bank goes below $0" },
  { key: "uncommon", label: "✔️ Uncommon recurring payments", detail: "An uncommon recurring payment (every 3 months or less often) in the calendar's five weeks" },
  { key: "cost", label: "❗️ Days with a cost", detail: "A day you have a cost" },
  { key: "meals", label: "🍽️ Days the Pantry is short", detail: "A day whose meals the Pantry doesn't have enough for (Kitchen)" },
  { key: "expired", label: "🥫 Foods that expire", detail: "3 days before a food in the Pantry expires, and on the day (Kitchen)" }
];
// The kitchen's two, which Settings' Kitchen Settings card shows too (the same switches: either one changes both)
const KITCHEN_KINDS = ["meals", "expired"];
// The Kitchen Settings card's ? for each of its reminders
const KITCHEN_REMINDER_HELP = {
  meals: [["When: ", "on a day whose meals the Pantry won't have enough for, worked out the same way as the days with a red corner."], ["Whose: ", "your account's, the same switch as the Reminders card's, so it comes on every device you get reminders on."]],
  expired: [["When: ", "3 days before a food in the Pantry expires, and again on the day (its expiration day, in the Pantry). A food that's used up is left out."], ["Without it: ", "the Kitchen tab's Pantry still shows what expires within a week, and what's past its day."]]
};
function renderReminderCard() {
  showReminderChoices();
  const box = document.getElementById("reminderKinds");
  if (box.dataset.drawn) {
    for (const input of box.querySelectorAll("input")) input.checked = (reminderSettings.kinds || []).includes(input.dataset.kind);
    return;
  }
  box.dataset.drawn = "1";
  for (const kind of REMINDER_KINDS) box.append(reminderKindSwitch(kind));
}

// One kind's switch, with what it's about under it
function reminderKindSwitch(kind) {
  const toggle = BudgetUI.checkboxField({ label: kind.label, checked: (reminderSettings.kinds || []).includes(kind.key) });
  toggle.input.dataset.kind = kind.key;
  toggle.input.addEventListener("change", () => setReminderKind(kind.key, toggle.input.checked));
  const item = BudgetUI.element("div", "reminderKind");
  item.append(toggle.el, BudgetUI.element("span", "panelHint", kind.detail));
  return item;
}

// The kinds, the time, and the budget show once reminders have somewhere to go on this device: push notifications on here,
// or the calendar link (push is turned on one device at a time, so each device decides for itself)
function showReminderChoices() {
  const delivered = !!pushSubscription || !!reminderSettings?.calendarUrl;
  document.getElementById("reminderChoices").hidden = !delivered;
  document.getElementById("reminderOffNote").hidden = delivered;
  renderRecipesCard();
}

// Turn one kind of reminder on or off, from the Reminders card or the Kitchen Settings card (the account's: both cards show it as
// it's saved, and go back when it couldn't save)
async function setReminderKind(key, on) {
  const picked = new Set(reminderSettings.kinds || []);
  if (on) picked.add(key);
  else picked.delete(key);
  const kinds = REMINDER_KINDS.map(kind => kind.key).filter(kind => picked.has(kind));
  const inputs = [...document.querySelectorAll("#reminderKinds input, #recipesReminders input")];
  inputs.forEach(input => { input.disabled = true; });
  const result = await budgetApi("/api/notify/kinds", { kinds });
  inputs.forEach(input => { input.disabled = false; });
  if (result.ok && result.data) {
    reminderSettings = result.data;
    BudgetUI.showToast(kinds.length > 0 ? "Saved: which reminders you get." : "Saved: no reminders for now.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't save which reminders you get. Please try again."), true);
  }
  renderReminderCard();
}

// Settings' Kitchen Settings card: this device's own switches (Kitchen.js settings, each on to start), and the account's two
// kitchen reminders (the Reminders card's own switches for them, shown here too, once they're in)
const RECIPE_SWITCHES = [
  { key: "glowDays", label: "Glow days the Pantry is short", detail: "On Home, while the calendar shows Meals: a day whose meals the Pantry doesn't have enough for glows red from its top left corner",
    help: [
      ["How it's worked out: ", "the meals from today on use the Pantry up in order, the soonest first, and with several of a food, what expires first goes first. A day whose meals it doesn't have enough for glows, so once a food runs out, only the later days that need it do."],
      ["Names: ", "capitals, a plural (\"eggs\" and \"egg\"), and a food's other names in Your Foods count as the same food."],
      ["Units: ", "weights count together (g, kg, oz, lbs), and so do volumes (tsp, tbsp, cups, ml, liters, quarts, gallons) and counts (blank, each, a dozen). Any other unit only counts with the same unit."],
      ["Without an amount: ", "a meal's food only has to be in the Pantry, and a Pantry food never runs out."],
      ["It's OK: ", "a food marked OK in its meal's window is one that meal can go without, so it doesn't make the day glow."]
    ] },
  { key: "glowRecipes", label: "Glow recipes the Pantry can't make", detail: "On the Kitchen tab: a recipe the Pantry doesn't have enough for now glows red",
    help: [["Now: ", "a recipe glows when the Pantry, as it is now, doesn't have enough for all of its foods together. Its window says which ones."]] },
  { key: "glowPantry", label: "Glow foods the meals run short of", detail: "In the Pantry: a food the meals on your calendar's five weeks need more of glows red",
    help: [
      ["Which foods: ", "the ones the meals from today through the end of your calendar's five weeks need more of than the Pantry will have when they come."],
      ["Low too: ", "a food at or below its Low At is red with this on or off."],
      ["Not in the Pantry at all: ", "a note under the Pantry names the foods the meals need that it doesn't have."]
    ] },
  { key: "glowExpiring", label: "Glow foods that expire soon", detail: "In the Pantry: a food that expires within a week, or already has, glows orange. On Home, while the calendar shows Meals: the day it expires glows orange from its top left corner.",
    help: [
      ["Which foods: ", "the Pantry's foods with an expiration day. One that's used up (an amount of 0) doesn't count."],
      ["On Home: ", "only today and later days glow. Open one to see which foods expire on it."],
      ["Red comes first: ", "a food or a day that's also short of what the meals need is red."],
      ["Off: ", "the Pantry still says how soon each food expires, under its day."]
    ] },
  { key: "useMeals", label: "Use meals from the Pantry", detail: "A meal's foods come out of the Pantry on its day, or right away when it's added to today. Deleting it, or moving it to a day ahead, puts them back.",
    help: [
      ["When: ", "the first time Prismal Planning opens on or after a meal's day, on a device with this on (starting with the day it's turned on). For a meal added to today or the last week, right away."],
      ["Put back: ", "deleting a meal, or moving it to a day ahead, puts back what it took. Changing its foods puts the old ones back and takes the new ones."],
      ["How much: ", "each of the meal's foods, never below 0. With several of a food, what expires first is used first. A Pantry food without an amount stays as it is."],
      ["Once: ", "the budget keeps the last day it reached, so another device with this on never takes the same meals out again."],
      ["Taking it back: ", "Undo puts back the meal and the Pantry's amounts together. Change Logs lists each day's meals, with an Undo of its own."]
    ] },
  { key: "askUsed", label: "Ask what meals used", detail: "The day after a meal, Home asks which foods it used. What came out of the Pantry is picked already, and you can pick another of the same food, change an amount, or say it wasn't made.",
    help: [
      ["When: ", "the first time Home opens the day after a meal, once a day on each device with this on, until it's answered on one of them. Use meals from the Pantry has to be on too."],
      ["Others to pick: ", "the Pantry's other foods with the same name (another brand, size, or expiration day). One you pick takes the place of what came out by itself, and that goes back."],
      ["Not made: ", "turn the meal off, and all of its foods go back in the Pantry."],
      ["Later: ", "it's asked again the next day, for up to a week. The Kitchen tab's Pantry has the same window, under What Was Used?"],
      ["Changed your mind? ", "Undo takes an answer back, and What Was Used? opens the last week's meals again."]
    ] },
  { key: "listLow", label: "Shopping list: low foods", detail: "On the Lists page: the Pantry's foods at or below their Low At go on the Shopping list by themselves, in red",
    help: [
      ["Low At: ", "the box at a food's left in the Pantry. Once its amount is at or below it, the food is low. Several of a food, like two brands of milk, share one and count together."],
      ["Off the list: ", "it comes off by itself once the Pantry has more than that again."]
    ] },
  { key: "listMeals", label: "Shopping list: foods the meals need", detail: "On the Lists page: the foods the meals on your calendar's five weeks need more of go on the Shopping list by themselves, in red",
    help: [
      ["Which foods: ", "the same ones \"Glow foods the meals run short of\" finds, and the ones the Pantry doesn't have at all, with how much more the meals need when that's known."],
      ["Off the list: ", "it comes off by itself once the Pantry has enough."]
    ] },
  { key: "listExpiring", label: "Shopping list: foods that expire soon", detail: "On the Lists page: the Pantry's foods that expire within a week, or already have, go on the Shopping list by themselves, in orange",
    help: [
      ["More that lasts longer: ", "a food stays off the list while the Pantry also has some that expires later, or that has no expiration day."],
      ["Off the list: ", "it comes off by itself once its day is changed, it's used up (an amount of 0), or it's deleted from the Pantry."]
    ] }
];

// Settings' Kitchen Settings card: its switches (this device's own, drawn once and then kept matching the Kitchen's
// settings) and its two reminders (the account's, the same switches as the Reminders card's), each with its ?
function renderRecipesCard() {
  const switches = document.getElementById("recipesSwitches");
  if (!switches || !window.Kitchen) return;
  if (!switches.dataset.drawn) {
    switches.dataset.drawn = "1";
    for (const item of RECIPE_SWITCHES) {
      const toggle = BudgetUI.checkboxField({ label: item.label, checked: Kitchen.settings()[item.key] });
      toggle.input.dataset.setting = item.key;
      toggle.input.addEventListener("change", () => {
        Kitchen.setSetting(item.key, toggle.input.checked);
        BudgetUI.showToast(`${item.label}: ${toggle.input.checked ? "on" : "off"}, on this device.`);
      });
      const row = BudgetUI.element("div", "reminderKind");
      row.append(toggle.el, BudgetUI.element("span", "panelHint", item.detail));
      switches.append(row);
      // (Its ? goes beside it, once it's in the card)
      BudgetUI.addSwitchHelp(toggle.el, `How "${item.label}" works`, BudgetUI.helpList(item.help));
    }
    document.addEventListener("kitchen:settings", renderRecipesCard);
  } else {
    for (const input of switches.querySelectorAll("input")) input.checked = Kitchen.settings()[input.dataset.setting];
  }
  const reminders = document.getElementById("recipesReminders");
  const note = document.getElementById("recipesRemindersNote");
  if (!reminderSettings) {
    reminders.hidden = true;
    note.textContent = "Its reminders show once your reminder settings load.";
    return;
  }
  reminders.hidden = false;
  if (!reminders.dataset.drawn) {
    reminders.dataset.drawn = "1";
    for (const key of KITCHEN_KINDS) {
      const row = reminderKindSwitch(REMINDER_KINDS.find(kind => kind.key === key));
      reminders.append(row);
      const toggle = row.querySelector("label");
      if (toggle && KITCHEN_REMINDER_HELP[key]) BudgetUI.addSwitchHelp(toggle, `How "${toggle.textContent.trim()}" works`, BudgetUI.helpList(KITCHEN_REMINDER_HELP[key]));
    }
  } else {
    for (const input of reminders.querySelectorAll("input")) input.checked = (reminderSettings.kinds || []).includes(input.dataset.kind);
  }
  const delivered = !!pushSubscription || !!reminderSettings.calendarUrl;
  note.textContent = delivered
    ? "These are your account's, the same as the Reminders card's switches for them."
    : "These are your account's, the same as the Reminders card's switches for them. They come once notifications are on for this device, or the calendar link is (the Reminders card).";
}

//#endregion

// =====================================================================
// #region LANGUAGE AND DATES (this device)
// =====================================================================
// Translating is the browser's own (the card says how). The date format is this device's own (from its
// language and region) unless one is picked here; it's kept on this device, even after signing out, and
// decides how dates show and how typed ones are read (see "Dates people see and type" in Dates.js).

// This device's name (Layout.js thisDeviceName): kept on this device, even after signing out, and saved with each change
// made here from then on. Saved when the box is left (or Enter is pressed); blank goes back to the kind of device it is.
function wireDeviceName() {
  const input = document.getElementById("deviceName");
  if (!input) return;
  input.placeholder = guessDeviceName();
  input.maxLength = DEVICE_NAME_MAX;
  try { input.value = localStorage.getItem(DEVICE_NAME_KEY) || ""; } catch (e) {}
  let saved = input.value;
  input.addEventListener("keydown", (event) => { if (event.key === "Enter") input.blur(); });
  input.addEventListener("change", () => {
    const name = input.value.replace(/\s+/g, " ").trim().slice(0, DEVICE_NAME_MAX);
    input.value = name;
    if (name === saved) return;
    try {
      if (name) localStorage.setItem(DEVICE_NAME_KEY, name);
      else localStorage.removeItem(DEVICE_NAME_KEY);
    } catch (e) {
      BudgetUI.showToast("This browser isn't keeping site data, so its name can't be saved.", true);
      return;
    }
    saved = name;
    BudgetUI.showToast(`Changes made here show as ${thisDeviceName()} in Change Logs now.`);
  });
}

function wireDateFormat() {
  const select = document.getElementById("dateFormat");
  if (!select) return;
  let picked = "";
  try { picked = localStorage.getItem(DATE_FORMAT_KEY) || ""; } catch (e) {}
  select.append(
    new Option(`This device's own (${DATE_FORMATS[deviceDateFormat()].pattern})`, ""),
    ...Object.entries(DATE_FORMATS).map(([key, format]) => new Option(format.pattern, key))
  );
  select.value = Object.prototype.hasOwnProperty.call(DATE_FORMATS, picked) ? picked : "";
  renderDateFormatNote();
  select.addEventListener("change", () => {
    try {
      if (select.value) localStorage.setItem(DATE_FORMAT_KEY, select.value);
      else localStorage.removeItem(DATE_FORMAT_KEY);
    } catch (e) {
      BudgetUI.showToast("This browser isn't keeping site data, so the date format can't be saved.", true);
    }
    formatPicksChanged();
    renderDateFormatNote();
    BudgetUI.showToast(`Dates show like ${showDate(sampleDate())} now.`);
  });
}

// The example date: October 5 this year (its day and month differ, so each order looks different)
function sampleDate() {
  return new Date(new Date().getFullYear(), 9, 5);
}

// An example of how dates show (and are read) in the format in use
function renderDateFormatNote() {
  const sample = sampleDate();
  document.getElementById("dateFormatNote").textContent =
    `October 5, ${sample.getFullYear()} shows as ${showDate(sample)}, and dates you type are read the same way (${DATE_FORMATS.ymd.pattern} always works too).`;
}

// Times of day, 12-hour or 24-hour (kept on this device, like the date format): the calendar's times, a zoomed day's
// hours, and the times the site writes out. The boxes times are typed in are the browser's own, so they follow the
// device's setting.
function wireTimeFormat() {
  const select = document.getElementById("timeFormat");
  if (!select) return;
  let picked = "";
  try { picked = localStorage.getItem(TIME_FORMAT_KEY) || ""; } catch (e) {}
  select.append(
    new Option(`This device's own (${deviceTwelveHour() ? "1:00 PM" : "13:00"})`, ""),
    new Option("12-hour (1:00 PM)", "12"),
    new Option("24-hour (13:00)", "24")
  );
  select.value = picked === "12" || picked === "24" ? picked : "";
  renderTimeFormatNote();
  select.addEventListener("change", () => {
    try {
      if (select.value) localStorage.setItem(TIME_FORMAT_KEY, select.value);
      else localStorage.removeItem(TIME_FORMAT_KEY);
    } catch (e) {
      BudgetUI.showToast("This browser isn't keeping site data, so the time format can't be saved.", true);
    }
    formatPicksChanged();
    renderTimeFormatNote();
    BudgetUI.showToast(`Times show like ${showClockTime(sampleTime())} now.`);
  });
}

// The example time: 1:30 in the afternoon
function sampleTime() {
  const time = new Date();
  time.setHours(13, 30, 0, 0);
  return time;
}

function renderTimeFormatNote() {
  document.getElementById("timeFormatNote").textContent =
    `Half past one in the afternoon shows as ${showClockTime(sampleTime())} on the calendar. The boxes you type times in are your browser's own, so they follow your device's setting.`;
}

//#endregion

// =====================================================================
// #region SOUNDS (this device)
// =====================================================================
// Music and sound effects, each on or off for this device (Sounds.js keeps them)

function wireSounds() {
  const music = document.getElementById("musicSwitch");
  const effects = document.getElementById("effectsSwitch");
  if (!music || !effects || !window.Sounds) {
    document.getElementById("soundView")?.setAttribute("hidden", "");
    return;
  }
  music.checked = Sounds.musicOn();
  effects.checked = Sounds.effectsOn();
  music.addEventListener("change", () => Sounds.setMusic(music.checked));
  effects.addEventListener("change", () => {
    Sounds.setEffects(effects.checked);
    if (effects.checked) Sounds.play("ding");
  });
  document.getElementById("soundNote").textContent = "They mix with your own music or podcasts instead of stopping them (on an iPhone, the silent switch silences them).";
}

//#endregion

// =====================================================================
// #region REDUCED MOTION (this device)
// =====================================================================
// The starfield holding still, and the other animations off, each kept on this device (Boot.js Motion). A device that
// asks for less motion in its own settings has both already (and no starfield at all), so the switches show that. The third
// is for more motion, not less: waves that never quite stop, which need the other animations on.

function wireMotion() {
  const stars = document.getElementById("stillStarsSwitch");
  const animations = document.getElementById("lessMotionSwitch");
  const waves = document.getElementById("gentleWavesSwitch");
  if (!stars || !animations || !waves || !window.Motion) {
    document.getElementById("motionView")?.setAttribute("hidden", "");
    return;
  }
  const deviceAsks = Motion.deviceAsks();
  stars.checked = deviceAsks || Motion.isOn("stars");
  animations.checked = deviceAsks || Motion.isOn("animations");
  waves.checked = Motion.isOn("waves");
  stars.disabled = animations.disabled = deviceAsks;
  const wavesCan = () => { waves.disabled = window.lessMotion(); };
  wavesCan();
  document.getElementById("motionNote").textContent = deviceAsks
    ? "This device asks for less motion in its own settings, so the starfield is off, and so are the other animations."
    : `Other animations are pages sliding in, windows growing out of their buttons, and days ${CLASSIC_STYLE ? "zooming in" : "opening"}. Small ones too, like amounts counting and cards unfolding.`;
  for (const [input, which] of [[stars, "stars"], [animations, "animations"], [waves, "waves"]]) {
    input.addEventListener("change", () => {
      if (Motion.set(which, input.checked)) return wavesCan();
      input.checked = !input.checked;
      BudgetUI.showToast("This browser isn't keeping site data, so this can't be saved.", true);
    });
  }
}

//#endregion

// =====================================================================
// #region THEME (this browser)
// =====================================================================
// The two styles (Budget UI.js styleChoices), then a button for each theme (its swatch, its name, and a few words), then each Custom theme kept with the account (made on
// any of its devices), and New Custom Theme at the end, which opens a window to make one (openCustomTheme). Picking one
// shows it right away and keeps it in this browser (Boot.js Themes): each device keeps its own choice, and the account
// only keeps the Custom themes' list (POST /api/account/themes). A Custom theme this browser made before the list was
// kept with the account joins it once the account loads (adoptDeviceTheme). (accountThemes: at the top.)

function wireThemes() {
  const holder = document.getElementById("themeChoices");
  if (!holder || !window.Themes) {
    document.getElementById("themeView")?.setAttribute("hidden", "");
    return;
  }
  document.getElementById("styleField")?.append(BudgetUI.styleChoices({ spot: "themeView" }));
  drawThemeChoices();
}

// The Custom themes to offer: the account's, and this browser's own when the account doesn't have it (offline, or not
// loaded yet)
function customThemeList() {
  const list = Array.isArray(accountThemes) ? [...accountThemes] : [];
  const own = Themes.custom();
  if (own && !list.some(theme => own.id && theme.id === own.id)) list.push({ ...own, name: own.name || "My Theme" });
  return list;
}

// The Theme card's buttons: the site's themes, then each Custom theme (customThemeList), then New Custom Theme. (The
// account loading with the same Custom themes this browser had draws nothing again.)
function drawThemeChoices() {
  const holder = document.getElementById("themeChoices");
  if (!holder) return;
  const drawnWith = JSON.stringify(customThemeList());
  if (drawnWith === themesDrawn) return renderThemes();
  themesDrawn = drawnWith;
  const button = (key, words, onPick) => {
    const choice = BudgetUI.pictureChoice({ swatch: key, ...words }, onPick);
    choice.dataset.theme = key;
    return choice;
  };
  const builtIn = BudgetUI.THEME_INFO.map(theme => button(theme.key, theme, () => pickTheme(theme)));
  // (A Custom theme tapped while it's on opens to change it)
  const customs = customThemeList().map((theme) => {
    const choice = button("custom", { name: theme.name, about: "Your own", custom: theme }, (tapped) => {
      if (customIsOn(theme)) openCustomTheme(tapped, theme);
      else pickCustomTheme(theme);
    });
    choice.dataset.customId = theme.id || "";
    return choice;
  });
  const make = button("new", { name: "New Custom Theme", about: "Make your own" }, (tapped) => openCustomTheme(tapped, null));
  make.removeAttribute("role");
  make.classList.add("newThemeChoice");
  holder.replaceChildren(...builtIn, ...customs, make);
  renderThemes();
}

// Is this Custom theme the one this browser shows?
function customIsOn(theme) {
  if (Themes.saved() !== "custom") return false;
  const own = Themes.custom();
  return !!own && (own.id || "") === (theme.id || "");
}

// Which one is picked
function renderThemes() {
  const saved = Themes.saved();
  document.querySelectorAll("#themeChoices .themeChoice[role='radio']").forEach((choice) => {
    const on = choice.dataset.theme === "custom"
      ? customIsOn({ id: choice.dataset.customId })
      : choice.dataset.theme === saved;
    choice.setAttribute("aria-checked", String(on));
  });
}

// A theme's button tapped: it shows right away, this browser keeps it, and the icons this device made follow it
async function pickTheme(theme) {
  const before = Themes.saved();
  if (!(await Moves.spread(() => Themes.set(theme.key)))) {
    BudgetUI.showToast("This browser isn't keeping site data, so the theme can't be saved.", true);
    return;
  }
  renderThemes();
  if (theme.key !== before) themeChanged();
}

// A Custom theme's button tapped while another is on
async function pickCustomTheme(theme) {
  if (!(await Moves.spread(() => Themes.saveCustom(theme)))) {
    BudgetUI.showToast("This browser isn't keeping site data, so the theme can't be saved.", true);
    return;
  }
  renderThemes();
  themeChanged();
  BudgetUI.showToast(`${theme.name} is on, in this browser. Tap it again to change it.`);
}

// After this browser's theme changes: the card says where else to pick it (settings.html #themeNotice), and the home
// screen icons this device made get it, for a phone whose icon apps keep their own storage (Boot.js iconPageLook)
function themeChanged() {
  const notice = document.getElementById("themeNotice");
  if (notice) notice.hidden = false;
  sendThemeToIcons();
}

// This browser's theme, sent to the icons it made or used (Process Budget.js ownIconIds), when it has any
function sendThemeToIcons() {
  if (typeof ownIconIds !== "function") return;
  const icons = ownIconIds();
  if (icons.quick.length + icons.quickcal.length + icons.snapshot.length + icons.lists.length === 0) return;
  const theme = Themes.saved();
  const custom = theme === "custom" ? Themes.custom() : null;
  budgetApi("/api/account/icon-theme", { theme: custom ? { theme, custom } : { theme }, ...icons });
}

// Front Page Tabs: Home, then a box for each of the three tabs beside it (any of the Menu's pages: Layout.js PageTabs).
// Picking a page that's in another box swaps the two. Each change is kept with the account at once (POST
// /api/account/tabs) and shows on this page right away; Back To Kitchen, Lists, And Bob puts the site's own back.
function wireTabs(kept) {
  const holder = document.getElementById("tabChoices");
  const reset = document.getElementById("tabsReset");
  if (!holder || !window.PageTabs) return;
  window.PageTabs.take(kept);
  const save = async (tabs) => {
    holder.querySelectorAll("select").forEach(box => { box.disabled = true; });
    const result = await budgetApi("/api/account/tabs", { tabs });
    holder.querySelectorAll("select").forEach(box => { box.disabled = false; });
    if (!result.ok || !result.data) {
      BudgetUI.showToast(result.data?.error || "Couldn't change your tabs. Please check your connection and try again.", true);
      draw();
      return;
    }
    window.PageTabs.take(result.data.tabs);
    draw();
    BudgetUI.showToast("Your tabs are changed, on every device.");
  };
  const draw = () => {
    const picked = window.PageTabs.picked();
    const home = BudgetUI.element("p", "tabChoiceHome");
    home.append(BudgetUI.element("span", "fieldLabel", "Tab 1"), BudgetUI.element("span", "tabChoiceFixed", "Home"));
    holder.replaceChildren(home, ...picked.map((page, at) => {
      const label = BudgetUI.element("label", "settingsField");
      label.append(BudgetUI.element("span", "fieldLabel", `Tab ${at + 2}`));
      const box = BudgetUI.element("select", "selectInput");
      for (const choice of window.PageTabs.choices) box.append(new Option(window.PageTabs.info[choice].name, choice));
      box.value = page;
      box.addEventListener("change", () => {
        const tabs = [...picked];
        const other = tabs.indexOf(box.value);
        if (other !== -1) tabs[other] = tabs[at];
        tabs[at] = box.value;
        save(tabs);
      });
      label.append(box);
      return label;
    }));
    if (reset) reset.disabled = JSON.stringify(picked) === JSON.stringify(window.PageTabs.defaults);
  };
  reset?.addEventListener("click", () => save(null));
  draw();
}

// A new id for a Custom theme (the API's pattern: 8 to 16 lowercase letters and digits)
function newThemeId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, byte => byte.toString(36).padStart(2, "0")).join("").slice(0, 12);
}

// The account's Custom themes saved as LIST (resolves true once they are). Offline, or refused, the toast says so.
async function saveAccountThemes(list) {
  const result = await budgetApi("/api/account/themes", { themes: list.map(({ id, name, base, background, cards, words, glow, chosen, corners, font, stars, icons }) => ({ id, name, base, background, cards, words, glow, chosen, corners, font, stars, icons })) });
  if (!result.ok || !result.data || !Array.isArray(result.data.themes)) {
    BudgetUI.showToast(result.data?.error || "Couldn't save your Custom themes to your account. They're still on in this browser.", true);
    return false;
  }
  accountThemes = result.data.themes;
  return true;
}

// Once the account loads: its Custom themes show. This browser's own joins them when it has no id yet (made here before
// the account kept them, or while it couldn't be reached); one with an id the account doesn't have anymore was deleted
// on another device, so it goes here too (Prismal's look comes back if it was on); and one changed on another device is
// brought up to date here.
async function adoptDeviceTheme(list) {
  accountThemes = Array.isArray(list) ? list : [];
  const own = Themes.custom();
  const on = Themes.saved() === "custom";
  if (own && !own.id) {
    const theme = { ...own, id: newThemeId(), name: own.name || "My Theme" };
    if (accountThemes.length < LIMITS.customThemes && await saveAccountThemes([...accountThemes, theme])) {
      if (on) Themes.saveCustom(theme);
      else Themes.keepCustom(theme);
    }
  } else if (own) {
    const kept = accountThemes.find(theme => theme.id === own.id);
    if (!kept) {
      Themes.forgetCustom();
      if (on) {
        Themes.set("prismal");
        sendThemeToIcons();
      }
    } else if (JSON.stringify(Themes.tidyCustom(kept)) !== JSON.stringify(own)) {
      if (on) {
        Themes.saveCustom(kept);
        sendThemeToIcons();
      } else {
        Themes.keepCustom(kept);
      }
    }
  }
  drawThemeChoices();
}

// The Custom window: its name, a theme to start from, five colors (the page behind the cards, the cards, the words, the
// glow, and what's chosen), and corners, font, stars, and icons (each the starting theme's own, or another). It all
// shows behind the window as it changes (Themes.preview); Save keeps it with the account (so every device can pick it)
// and shows it in this browser, and Cancel (or ×) puts back the theme that was on. Starting from another theme fills in
// its colors. editing: the Custom theme being changed (Delete Theme takes it off the account), or null for a new one.
// (Its colors and choices: CUSTOM_COLORS and CUSTOM_PARTS, at the top.)
function openCustomTheme(origin, editing) {
  const saved = Themes.saved();
  const starting = editing || (saved === "custom" ? Themes.custom() : null);
  let draft = starting ? Themes.tidyCustom(starting) : Themes.tidyCustom({ base: saved === "custom" ? "prismal" : saved });
  if (!editing) {
    delete draft.id;
    delete draft.name;
  }
  let kept = false;
  BudgetUI.openPanel({
    origin,
    title: editing ? "Change Custom Theme" : "New Custom Theme",
    help: "theme",
    build(form, panel) {
      form.append(BudgetUI.element("p", "panelHint", "Start from any theme, then make it your own. It shows behind this window as you change it. Save keeps it with your account, so any of your devices can pick it, and puts it on in this browser."));

      const others = customThemeList().filter(theme => !editing || theme.id !== editing.id).length;
      const name = BudgetUI.textField({ label: "Name", value: editing ? editing.name : `My Theme${others > 0 ? ` ${others + 1}` : ""}`, maxLength: LIMITS.themeName });
      form.append(name.el);

      const base = BudgetUI.segmented(BudgetUI.THEME_INFO.map(theme => ({ key: theme.key, label: theme.name })), draft.base, (key) => {
        draft = { ...Themes.tidyCustom({ base: key }), ...(draft.id ? { id: draft.id } : {}) };
        fill();
        Themes.preview(draft);
      });
      form.append(BudgetUI.field("Start from", base.el));

      // The draft shown behind the window, once a frame at most (a color box being dragged changes many times a second)
      let previewFrame = 0;
      const previewSoon = () => {
        if (!previewFrame) previewFrame = requestAnimationFrame(() => {
          previewFrame = 0;
          if (!kept) Themes.preview(draft);
        });
      };

      const colors = BudgetUI.element("div", "customColors");
      const inputs = CUSTOM_COLORS.map(({ part, label }) => {
        const row = BudgetUI.element("label", "customColor");
        const input = BudgetUI.element("input", "colorInput");
        input.type = "color";
        input.setAttribute("aria-label", label);
        // (A browser with no color box shows a text box instead: wide enough for a typed #rrggbb, which counts once it's whole)
        if (input.type !== "color") {
          input.classList.add("colorText");
          input.placeholder = "#rrggbb";
          input.maxLength = 7;
          input.spellcheck = false;
          input.setAttribute("autocapitalize", "none");
        }
        input.addEventListener("input", () => {
          if (!/^#[0-9a-f]{6}$/i.test(input.value)) return;
          draft[part] = input.value.toLowerCase();
          previewSoon();
        });
        row.append(BudgetUI.element("span", "", label), input);
        colors.append(row);
        return [part, input];
      });
      form.append(BudgetUI.field("Colors", colors, { hint: "Glow is today, the page that's showing, and recommended buttons. Chosen is what's picked, like Cost or Gain." }));

      const choices = CUSTOM_PARTS.map(({ part, label, options }) => {
        const group = BudgetUI.segmented(options.map(([key, choiceName]) => ({ key, label: choiceName })), draft[part], (key) => {
          draft[part] = key;
          Themes.preview(draft);
        });
        form.append(BudgetUI.field(label, group.el));
        return [part, group];
      });

      // The colors and choices as the draft has them
      function fill() {
        base.set(draft.base);
        for (const [part, input] of inputs) input.value = draft[part];
        for (const [part, group] of choices) group.set(draft[part]);
      }
      fill();

      const buttons = BudgetUI.element("div", "panelButtons");
      if (editing) {
        const remove = BudgetUI.element("button", "budgetButton danger", "Delete Theme");
        remove.type = "button";
        remove.addEventListener("click", async () => {
          if (!window.confirm(`Delete ${editing.name}? Every device using it goes back to Prismal's look the next time Settings opens there.`)) return;
          panel.setBusy(true);
          const list = (accountThemes || []).filter(theme => theme.id !== editing.id);
          if (Array.isArray(accountThemes) && !await saveAccountThemes(list)) {
            panel.setBusy(false);
            return;
          }
          kept = true;
          const wasOn = customIsOn(editing);
          if ((Themes.custom()?.id || "") === (editing.id || "")) Themes.forgetCustom();
          if (wasOn) Themes.set("prismal");
          else Themes.endPreview();
          drawThemeChoices();
          themeChanged();
          panel.close();
          BudgetUI.showToast(`Deleted ${editing.name}.`);
        });
        buttons.append(remove);
      }
      const cancel = BudgetUI.element("button", "budgetButton", "Cancel");
      cancel.type = "button";
      cancel.addEventListener("click", () => panel.close());
      const save = BudgetUI.element("button", "budgetButton primary", "Save Theme");
      save.type = "submit";
      buttons.append(cancel, save);
      form.append(buttons);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        panel.setError("");
        const named = name.value();
        if (!named) {
          panel.setError("Give the theme a name.");
          return;
        }
        // (Without the account's list, or when it can't be saved, a new one stays this browser's, with no id: it joins the
        // account the next time Settings can reach it, adoptDeviceTheme)
        const theme = { ...Themes.tidyCustom(draft), name: named };
        delete theme.id;
        if (editing?.id) theme.id = editing.id;
        let withAccount = false;
        if (Array.isArray(accountThemes)) {
          if (!editing && accountThemes.length >= LIMITS.customThemes) {
            panel.setError(`Your account keeps up to ${LIMITS.customThemes} Custom themes. Delete one to make another.`);
            return;
          }
          const made = editing?.id ? theme : { ...theme, id: newThemeId() };
          panel.setBusy(true);
          withAccount = await saveAccountThemes(editing?.id ? accountThemes.map(item => (item.id === made.id ? made : item)) : [...accountThemes, made]);
          panel.setBusy(false);
          if (withAccount) theme.id = made.id;
        }
        if (!Themes.saveCustom(theme)) {
          panel.setError("This browser isn't keeping site data, so the theme can't be saved.");
          return;
        }
        kept = true;
        drawThemeChoices();
        themeChanged();
        panel.close();
        BudgetUI.showToast(withAccount ? `${theme.name} is on, in this browser, and kept with your account.` : `${theme.name} is on, in this browser.`);
      });

      // Closed without Save (Cancel, ×, Escape, or leaving the page): the theme that was on comes back
      new MutationObserver(() => {
        if (!kept && panel.panel.classList.contains("isClosing")) {
          kept = true;
          Themes.endPreview();
        }
      }).observe(panel.panel, { attributes: true, attributeFilter: ["class"] });

      Themes.preview(draft);
    }
  });
}

//#endregion

// =====================================================================
// #region PUSH NOTIFICATIONS (this device)
// =====================================================================

// Check whether this device already has push on, and make sure the server knows about it (a subscription made with
// keys the server no longer has can't be used, so it goes: see Notifications.js)
let pushChecked = false; // Whether they're on here is known
async function refreshPushState() {
  pushSubscription = null;
  if (PushNotifications.supported() && reminderSettings.push.available) {
    try {
      const subscription = await PushNotifications.current(reminderSettings.push.publicKey);
      if (subscription && Notification.permission === "granted") {
        const result = await budgetApi("/api/notify/push/subscribe", { subscription: subscription.toJSON(), timezone: currentTimeZone() });
        if (result.ok && result.data) {
          reminderSettings = result.data;
          pushSubscription = subscription;
        }
      }
    } catch (err) {
      console.warn("Couldn't check push notifications on this device:", err);
    }
  }
  pushChecked = true;
  renderPush();
}

// On or off for this device, always with a Turn On / Turn Off button. Where push can't work here (the server
// isn't set up, the browser can't, an iPhone not opened from its Home Screen, or notifications are blocked),
// the status says why, and so does Turn On.
function renderPush() {
  const status = document.getElementById("pushStatus");
  const buttons = document.getElementById("pushButtons");
  buttons.replaceChildren();
  renderReminderCard();
  if (!pushChecked && !pushBlockedReason() && Notification.permission === "granted") {
    status.textContent = "Checking this device...";
    return;
  }

  const otherDevices = reminderSettings.push.devices - (pushSubscription ? 1 : 0);
  const others = otherDevices > 0 ? ` They're also on for ${otherDevices} other device${otherDevices > 1 ? "s" : ""}.` : "";
  if (pushSubscription) {
    status.textContent = "On for this device. You'll get a notification at your reminder time on days that need one." + others;
    buttons.append(settingsButton("Turn Off", "danger", turnOffPush), settingsButton("Send Test", "", sendTestPush));
    return;
  }
  const blocked = pushBlockedReason();
  status.textContent = (blocked ? `Off for this device. ${blocked}` : "Off for this device.") + others;
  buttons.append(settingsButton("Turn On", "primary", blocked ? () => BudgetUI.showToast(blocked, true) : turnOnPush));
}

// Why push can't be turned on here, or "" when it can
function pushBlockedReason() {
  if (!reminderSettings.push.available) return "Push notifications aren't set up on the server yet.";
  if (!PushNotifications.supported()) {
    return PushNotifications.needsHomeScreen()
      ? "On iPhone and iPad, add Prismal Planning to your Home Screen first (tap Share, then Add to Home Screen), then open it from there to turn these on."
      : "This browser doesn't support push notifications.";
  }
  return Notification.permission === "denied" ? PUSH_BLOCKED_TEXT : "";
}

// Turn On: allow notifications (the browser asks, right after the tap), subscribe this device, and tell the server
async function turnOnPush(event) {
  event.currentTarget.disabled = true;
  try {
    const result = await PushNotifications.turnOn(reminderSettings.push.publicKey);
    if (!result.ok) {
      BudgetUI.showToast(result.blocked ? PUSH_BLOCKED_TEXT : result.message, true);
      return;
    }
    reminderSettings = result.settings;
    pushSubscription = result.subscription;
    queueReminderPlanSync(true); // Make sure the server has the latest reminder days
    BudgetUI.showToast("Push notifications are on for this device.");
  } catch (err) {
    console.error("Couldn't turn on push notifications:", err);
    BudgetUI.showToast("Couldn't turn on push notifications. Please try again.", true);
  } finally {
    renderPush();
  }
}

// Turn Off: drop this device's subscription, here and on the server (and Home stops asking to turn it on here)
async function turnOffPush(event) {
  event.currentTarget.disabled = true;
  const subscription = pushSubscription;
  const result = await budgetApi("/api/notify/push/unsubscribe", { endpoint: subscription.endpoint });
  if (result.ok && result.data) reminderSettings = result.data;
  // Even if the server missed this, an unsubscribed device is removed the next time a push bounces
  await subscription.unsubscribe().catch(() => {});
  pushSubscription = null;
  PushNotifications.setOff(true);
  BudgetUI.showToast("Push notifications are off for this device.");
  renderPush();
}

// Send Test: a notification to this device now
async function sendTestPush(event) {
  const button = event.currentTarget;
  button.disabled = true;
  const result = await budgetApi("/api/notify/push/test", { endpoint: pushSubscription.endpoint });
  button.disabled = false;
  if (result.ok && result.data && result.data.sent > 0) {
    BudgetUI.showToast("Test sent. It should show up in a few seconds.");
  } else {
    BudgetUI.showToast((result.data && result.data.error) || "The test didn't go through. Try turning push off and back on.", true);
  }
}

//#endregion

// =====================================================================
// #region CALENDAR LINK
// =====================================================================

function renderCalendarLink() {
  const status = document.getElementById("calendarStatus");
  const input = document.getElementById("calendarUrl");
  const buttons = document.getElementById("calendarButtons");
  buttons.replaceChildren();
  renderReminderCard();
  const url = reminderSettings.calendarUrl;
  input.hidden = !url;

  if (!url) {
    input.value = "";
    status.textContent = "Off. Turn it on for your private link.";
    buttons.append(settingsButton("Turn On", "primary", () => setCalendarLink("on")));
    return;
  }

  input.value = url;
  status.textContent = "On. Add this link to your calendar app (how is below), and keep it private.";
  const webcal = url.replace(/^https?:\/\//, "webcal://");
  buttons.append(
    settingsButton("Copy Link", "primary", copyCalendarLink),
    settingsLink("Apple Calendar", webcal, false),
    settingsLink("Google Calendar", "https://calendar.google.com/calendar/render?cid=" + encodeURIComponent(webcal), true),
    settingsButton("New Link", "", () => {
      if (window.confirm("Make a new link? The old one stops working, so you'd add the new one to your calendar again.")) setCalendarLink("reset");
    }),
    settingsButton("Turn Off", "danger", () => {
      if (window.confirm("Turn off the calendar link? Calendars using it stop getting reminders.")) setCalendarLink("off");
    })
  );
}

// action: "on" | "reset" (new link, the old one stops working) | "off"
async function setCalendarLink(action) {
  document.querySelectorAll("#calendarButtons button").forEach(button => { button.disabled = true; });
  const result = await budgetApi("/api/notify/calendar", { action });
  if (result.ok && result.data) {
    reminderSettings = result.data;
    if (action !== "off") queueReminderPlanSync(true); // Make sure the feed has the latest reminder days
    BudgetUI.showToast(action === "off" ? "Calendar link turned off." : action === "reset" ? "New calendar link made." : "Calendar link is on.");
  } else {
    BudgetUI.showToast("Couldn't change the calendar link. Please try again.", true);
  }
  renderCalendarLink();
}

// Copy Link (or select it where copying isn't allowed)
async function copyCalendarLink() {
  const input = document.getElementById("calendarUrl");
  try {
    await navigator.clipboard.writeText(input.value);
    BudgetUI.showToast("Link copied.");
  } catch (err) {
    input.select(); // Copying wasn't allowed, so select it for the user to copy
    BudgetUI.showToast("Copy the selected link.", true);
  }
}

//#endregion

// =====================================================================
// #region ACCOUNT (email, password, reset link, delete account)
// =====================================================================

function wireAccount() {
  document.getElementById("emailForm").addEventListener("submit", changeEmail);
  document.getElementById("addOtherEmailButton").addEventListener("click", (event) => openOtherEmailPanel(event.currentTarget));
  document.getElementById("ageForm").addEventListener("submit", changeAge);
  // The birth date: typed (a 2-digit year is a past one), or picked on a calendar (up to 120 years ago; it starts on the
  // box's date)
  const ageInput = document.getElementById("ageInput");
  const now = createSafeMidnight(new Date());
  ageInput.placeholder = datePattern();
  ageInput.translate = false;
  ageInput.after(BudgetUI.datePickerButton(ageInput, "Birth date", { min: new Date(now.getFullYear() - MAX_AGE, now.getMonth(), now.getDate()), max: now, today: false, pastYears: true }));
  document.getElementById("quickBalancesSwitch").addEventListener("change", (event) => setQuickBalances(event.currentTarget));
  document.getElementById("quickcalEditSwitch").addEventListener("change", (event) => setQuickcalEdit(event.currentTarget));
  document.getElementById("passwordForm").addEventListener("submit", changePassword);
  document.getElementById("passkeyForm").addEventListener("submit", addPasskey);
  document.getElementById("signOutEverywhereButton").addEventListener("click", signOutEverywhere);
  document.getElementById("outsideForm").addEventListener("submit", makeOutsideKey);
  document.getElementById("outsideBudget").addEventListener("change", renderOutsideAccess);
  document.getElementById("outsideAccess").addEventListener("change", renderOutsideAccess);
  document.getElementById("outsideCopyButton").addEventListener("click", copyOutsideKey);
  document.getElementById("outsideDoneButton").addEventListener("click", closeNewKey);
  document.getElementById("downloadDataButton").addEventListener("click", downloadMyData);
  document.getElementById("uploadBackupButton").addEventListener("click", () => document.getElementById("uploadBackupFile").click());
  document.getElementById("uploadBackupFile").addEventListener("change", readBackupFile);
  document.getElementById("deleteForm").addEventListener("submit", deleteAccount);
}

// The account cards: email (and whether it's verified), age, the reset link, Quick Budget icons, and analytics
function renderAccount() {
  document.getElementById("emailStatus").textContent = account.email
    ? `Signed in as ${account.username}. Password reset links go to your Default email, the first one here.`
    : `Signed in as ${account.username}. Your account doesn't have an email yet. Add one so you can reset your password if you forget it.`;
  document.getElementById("emailFormHeading").textContent = account.email ? "Change Your Default" : "Add Your Email";
  document.getElementById("emailButton").textContent = account.email ? "Change Email" : "Add Email";
  document.getElementById("passwordFormUsername").value = account.username;
  renderAge();

  const status = document.getElementById("passwordStatus");
  const buttons = document.getElementById("passwordButtons");
  buttons.replaceChildren();
  if (!account.canEmail) {
    status.textContent = "Password reset emails aren't set up on the server yet.";
  } else if (!account.email) {
    status.textContent = "Add an email above first. That's where the reset link goes.";
  } else {
    status.textContent = `Get a link at ${account.email} to choose a new password. It works once, for an hour. A reset signs you out on every device, and turns passkey sign-in off until you turn it back on.`;
    buttons.append(settingsButton("Email Me A Reset Link", "primary", sendResetLink));
  }
  renderEmails();
  renderQuickIcons();
  renderSnapshotIcons();
  renderListIcons();
  renderQuickBalances();
  renderQuickcalEdit();
  renderAnalytics();
  renderPasswordless();
}

// A new password: the other devices are signed out and Quick Budget, Quick Calendar, Quick Lists, and Snapshot icons
// and outside apps' keys stop; this one gets a new session
async function changePassword(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const newPassword = document.getElementById("newPassword").value;
  // The API's rule (passwords.js): LIMITS.passwordMin to LIMITS.password characters, any at all, counted as Unicode characters
  const length = [...newPassword.normalize("NFKC")].length;
  if (length < LIMITS.passwordMin || length > LIMITS.password) {
    BudgetUI.showToast(length < LIMITS.passwordMin ? `Your new password must be at least ${LIMITS.passwordMin} characters.` : `Your new password can be at most ${LIMITS.password} characters.`, true);
    return;
  }
  if (newPassword !== document.getElementById("newPasswordAgain").value) {
    BudgetUI.showToast("The two new passwords don't match.", true);
    return;
  }
  setFormBusy(form, true);
  const send = (leakedOk) => budgetApi("/api/account/password", { password: document.getElementById("currentPassword").value, newPassword, ...(leakedOk ? { leakedOk: true } : {}) });
  let result = await send(false);
  // (Known from data breaches: a warning, not a refusal, and used anyway once the person says so)
  if (!result.ok && result.data && result.data.leaked) {
    if (!window.confirm("That password has shown up in data breaches, so it's one of the first that attackers try. A different one is safer.\n\nUse it anyway?")) {
      setFormBusy(form, false);
      document.getElementById("newPassword").focus();
      return;
    }
    result = await send(true);
  }
  setFormBusy(form, false);
  if (!result.ok || !result.data || !result.data.token) {
    BudgetUI.showToast(accountError(result, "Couldn't change your password. Please try again."), true);
    return;
  }
  localStorage.setItem("prismal_jwt", result.data.token);
  localStorage.setItem("prismal_last_activity", Date.now().toString());
  // (Every home screen icon stopped with the old password: Quick Calendar's count comes with the calendar, read again)
  const calendar = window.Fractals.data();
  const hadIcons = (account.quickIcons || 0) + (account.snapshotIcons || 0) + (account.listIcons || 0) + (calendar ? calendar.icons || 0 : 0) > 0;
  const hadKeys = !!outsideKeys && outsideKeys.length > 0;
  if (outsideKeys) outsideKeys = [];
  const first = account.hasPassword === false;
  account.quickIcons = 0;
  account.snapshotIcons = 0;
  account.listIcons = 0;
  account.hasPassword = true;
  account.recentUntil = null;
  // On standby (APPLE, GOOGLE, AND MICROSOFT):
  // if (signIns) signIns.hasPassword = true;
  form.reset();
  renderAccount();
  renderOutside();
  if (calendar) window.Fractals.load(true);
  // renderSignIns(); (On standby)
  const noted = account.email && account.canEmail ? " We emailed you a note about it." : "";
  const stopped = [hadIcons ? "your home screen icons" : "", hadKeys ? "your outside apps' keys" : ""].filter(Boolean).join(" and ");
  BudgetUI.showToast(`${first ? "Password set" : "Password changed"}. Your other devices were signed out${stopped ? `, and ${stopped} were turned off` : ""}.${noted}`);
}

// Change Email (needs the password): the new one takes the Default's place and gets a link to verify it
async function changeEmail(event) {
  event.preventDefault();
  const form = event.currentTarget;
  setFormBusy(form, true);
  const result = await budgetApi("/api/account/email", {
    email: document.getElementById("newEmail").value.trim(),
    password: document.getElementById("emailPassword").value
  });
  setFormBusy(form, false);
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't change the email. Please try again."), true);
    return;
  }
  const added = !account.email;
  const changed = result.data.email !== account.email;
  account = result.data;
  form.reset();
  renderAccount();
  // A new email needs verifying: the API emails it a link (and the old one a note that it changed)
  const verify = !changed ? "" : account.verificationSent
    ? " We emailed it a link to verify it (it works for 24 hours). If it isn't in your inbox, check your spam folder."
    : " Verify it with Send Verification Email above.";
  BudgetUI.showToast(added ? `Email added: ${account.email}.${verify}` : `Email changed to ${account.email}.${verify}`);
}

// Email a new verification link (the Default's button)
async function sendVerification(event) {
  const button = event.currentTarget;
  button.disabled = true;
  const result = await budgetApi("/api/account/verify-email", {});
  button.disabled = false;
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't send the verification email. Please try again."), true);
    return;
  }
  account = result.data;
  renderEmails();
  BudgetUI.showToast(account.alreadyVerified
    ? "Your email is already verified."
    : `Verification link sent to ${account.email}. It works for 24 hours. If it isn't in your inbox, check your spam folder.`);
}

// Back on this page after opening the link (another tab or app): check whether the email is verified now
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !account || !account.email || account.emailVerified) return;
  const result = await budgetApi("/api/account");
  if (!result.ok || !result.data || !result.data.emailVerified) return;
  account = result.data;
  renderEmails();
  BudgetUI.showToast("Your email is verified, so you can connect spreadsheets and calendars (Menu, then Budgets, Calendars & Spreadsheets) and add other emails now.");
});

// Prismal Planning is for people 18 and older. The birth date given when signing up can be fixed here (like a
// typo), never to one under 18 (the API checks it too).
const MIN_AGE = LIMITS.ageMin;
const MAX_AGE = LIMITS.age;

// The Birth Date card (an account from before birth dates has only an age, so its box starts empty). The box shows it in
// this device's date format.
function renderAge() {
  const status = account.birthdate
    ? `Prismal Planning is for people ${MIN_AGE} and older. Typed the wrong birth date when you signed up? Fix it here.`
    : `Prismal Planning is for people ${MIN_AGE} and older. Add your birth date here.`;
  document.getElementById("ageStatus").textContent = status;
  document.getElementById("ageInput").value = account.birthdate ? showDate(createSafeMidnight(account.birthdate, true)) : "";
}

// Save Birth Date (18 to 120 years ago): typed in this device's date format (or picked), sent as YYYY-MM-DD
async function changeAge(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const typed = document.getElementById("ageInput").value.trim();
  const date = typed ? parseTypedDate(typed, { pastYears: true }) : new Date(NaN);
  if (isNaN(date.getTime())) return BudgetUI.showToast(typed ? `That date isn't a real day. Use ${datePattern()}.` : "Enter your birth date.", true);
  const birthdate = formatToYMD(date);
  const now = createSafeMidnight(new Date());
  let age = now.getFullYear() - date.getFullYear();
  if (now.getMonth() < date.getMonth() || (now.getMonth() === date.getMonth() && now.getDate() < date.getDate())) age--;
  if (age < 0 || age > MAX_AGE) return BudgetUI.showToast("Enter your birth date.", true);
  if (age < MIN_AGE) return BudgetUI.showToast(`Prismal Planning is for people ${MIN_AGE} and older.`, true);
  if (birthdate === account.birthdate) return;
  setFormBusy(form, true);
  const result = await budgetApi("/api/account/birthdate", { birthdate });
  setFormBusy(form, false);
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't save your birth date. Please try again."), true);
    return;
  }
  account = result.data;
  renderAge();
  BudgetUI.showToast(`Your birth date is saved: ${showDate(createSafeMidnight(account.birthdate, true))}.`);
}

// Email Me A Reset Link
async function sendResetLink(event) {
  const button = event.currentTarget;
  button.disabled = true;
  const result = await budgetApi("/api/account/password-reset", {});
  button.disabled = false;
  if (result.ok) {
    BudgetUI.showToast(`Reset link sent to ${account.email}. It works for 1 hour. If it isn't in your inbox, check your spam folder.`);
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't send the reset link. Please try again."), true);
  }
}

// Delete Account (with the password and a confirmation), then off to the login page
async function deleteAccount(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const sharedOut = budgetList ? budgetList.budgets.filter(budget => budget.owned && budget.people.some(person => person.joined)).length : 0;
  const alsoShared = sharedOut > 0 ? ` ${sharedOut === 1 ? "One of your budgets is" : `${sharedOut} of your budgets are`} shared, and ${sharedOut === 1 ? "it goes" : "they go"} for everyone ${sharedOut === 1 ? "it's" : "they're"} shared with too.` : "";
  if (!window.confirm(`Delete your account and everything in your budgets? This can't be undone.${alsoShared}`)) return;
  setFormBusy(form, true);
  const result = await budgetApi("/api/account/delete", { password: document.getElementById("deletePassword").value });
  if (!result.ok) {
    setFormBusy(form, false);
    BudgetUI.showToast(accountError(result, "Couldn't delete the account. Please try again."), true);
    return;
  }
  // The account is gone: this device stops its push notifications, stops offering the account's
  // passkeys (where the browser supports it), and forgets the session (keeping its own choices, like analytics off)
  if (pushSubscription) await pushSubscription.unsubscribe().catch(() => {});
  if (passkeyInfo) Passkeys.syncList(passkeyInfo.userHandle, []);
  Passkeys.forgetLast();
  workspaceLoaded = false; // Nothing more to save (and leaving doesn't ask about it)
  clearSignedInData();
  transitionTo("/login.html?deleted=1", true, "right");
}

// An account without a password (only signing in with Apple, Google, or Microsoft makes one, and that's on standby):
// its password boxes hide, Password sets one, and Confirm It's You shows once this session's sign-in is more than a few
// minutes old (and again the moment it gets there)
let confirmTimer = 0;
function renderPasswordless() {
  if (!account) return;
  const noPassword = account.hasPassword === false;
  for (const id of ["emailPassword", "currentPassword", "passkeyPassword", "outsidePassword", "deletePassword"]) {
    const input = document.getElementById(id);
    input.required = !noPassword;
    input.closest(".settingsField").hidden = noPassword;
  }
  const passwordButton = document.querySelector("#passwordForm button[type=submit]");
  passwordButton.textContent = noPassword ? "Set Password" : "Change Password";
  document.querySelector("#passwordForm .panelHint").textContent = noPassword
    ? "Your account doesn't have a password yet. Set one to sign in with your username or email too. It signs out your other devices and turns off your Quick Budget, Quick Calendar, Quick Lists, and Snapshot icons and your outside apps' keys."
    : "A new password signs out your other devices and turns off your Quick Budget, Quick Calendar, Quick Lists, and Snapshot icons and your outside apps' keys. This device stays signed in.";

  clearTimeout(confirmTimer);
  const card = document.getElementById("confirmYou");
  const until = noPassword ? Number(account.recentUntil) || 0 : 0;
  card.hidden = !noPassword || Date.now() < until;
  if (noPassword && Date.now() < until) confirmTimer = setTimeout(renderPasswordless, until - Date.now() + 500);
  if (card.hidden) return;
  document.getElementById("confirmYouStatus").textContent = "Changing your email, setting a password, adding a passkey, making a key for an outside app, or deleting your account needs a sign-in from the last 10 minutes. Sign out and sign in again, then do it here.";
  // On standby (APPLE, GOOGLE, AND MICROSOFT): with one connected, the words end "Sign in again to confirm it's you, then
  // do it here." over a Confirm With button for each
  // const connected = signIns ? signIns.connected : [];
  // document.getElementById("confirmYouButtons").replaceChildren(...connected.map(link => {
  //   const provider = { id: link.provider, name: link.name };
  //   return settingsButton(`Confirm With ${link.name}`, "primary", (event) => startProvider(provider, "confirm", event.currentTarget));
  // }));
}

// The API's message, or a fallback (401: signed out, like after a password reset on another device). One that needs a
// recent sign-in first (an account without a password) brings up Confirm It's You too.
function accountError(result, fallback) {
  if (result.status === 401) return "You've been signed out. Please log in again.";
  if (result.status === 0) return "Couldn't reach the server. Please try again.";
  if (result.data && result.data.confirm) {
    account.recentUntil = 0;
    renderPasswordless();
    const card = document.getElementById("confirmYou");
    // (Opened, and the group it's in, so its words show: Layout.js CARDS)
    for (let fold = card; fold; fold = fold.parentElement && fold.parentElement.closest("[data-fold]")) {
      if (fold.classList.contains("isFolded")) showFold(fold, true);
    }
    card.scrollIntoView({ block: "center", behavior: window.lessMotion() ? "auto" : "smooth" });
  }
  return (result.data && result.data.error) || fallback;
}

// A form's boxes and buttons off while it sends (and back on after)
function setFormBusy(form, busy) {
  form.querySelectorAll("input, button").forEach(control => { control.disabled = busy; });
}

//#endregion

// =====================================================================
// #region EMAILS (the Default, and others that sign in too and whose spreadsheets can be connected)
// =====================================================================
// The Default (users.email) is where password reset links go. Another email of the account's owner: we email it a link,
// and once it's opened (the login page checks it), the email signs in to the account (with its password, and Forgot
// Password sends its link there), and spreadsheets its Google account shares with admin@prismalplanning.org can be
// connected. Each one shows whether it's confirmed or waiting (with Send Again), Make Default once it's confirmed, and
// Remove. Adding one needs the Default verified first, and the Default has Remove once another email is confirmed.

const MAX_OTHER_EMAILS = LIMITS.otherEmails;
const SHARING_EMAIL = "admin@prismalplanning.org";

// The list (the Default first), and Add Email (once the Default is verified)
function renderEmails() {
  const list = document.getElementById("emailList");
  const status = document.getElementById("otherEmailsStatus");
  const button = document.getElementById("addOtherEmailButton");
  list.replaceChildren(...(account.email ? [defaultEmailItem()] : []), ...(otherEmails || []).map(otherEmailItem));
  list.hidden = list.childElementCount === 0;
  // (An account without an email adds one with the form below first)
  status.hidden = !account.email;
  button.closest(".panelButtons").hidden = !account.email;
  if (!otherEmails) {
    status.textContent = "Couldn't load your other emails. Please refresh to try again.";
    button.disabled = true;
    return;
  }
  status.textContent = !account.emailVerified
    ? `Add another email of yours: it signs in to your account too, and spreadsheets its Google account shares with ${SHARING_EMAIL} can be connected. Verify your Default first.`
    : `Add another email of yours (up to ${MAX_OTHER_EMAILS}), and open the link we send it. Then it signs in to your account too (with your password), and spreadsheets its Google account shares with ${SHARING_EMAIL} can be connected.`;
  button.disabled = !account.emailVerified || !account.canEmail || otherEmails.length >= MAX_OTHER_EMAILS;
}

// The Default: verified or not (Send Verification Email while it isn't, since connecting spreadsheets needs it), and
// Remove once another email is confirmed (one of those takes its place)
function defaultEmailItem() {
  const item = BudgetUI.element("li", "sheetEmailItem");
  const about = BudgetUI.element("div", "sheetEmailAbout");
  const verified = account.emailVerified
    ? "Verified."
    : account.canEmail
      ? "Not verified yet: open the link we emailed it (check its spam folder too), or send a new one. It works for 24 hours. Connecting spreadsheets and calendars needs it verified."
      : "Not verified yet, and verification emails aren't set up on the server yet.";
  about.append(
    BudgetUI.noTranslate(BudgetUI.element("strong", "", account.email)),
    BudgetUI.element("span", "panelHint", `Default: password reset links go here. ${verified}`)
  );
  const buttons = BudgetUI.element("div", "sheetEmailButtons");
  if (!account.emailVerified && account.canEmail) buttons.append(settingsButton("Send Verification Email", "primary", sendVerification));
  if ((otherEmails || []).some(entry => entry.verified)) {
    const remove = settingsButton("Remove", "danger", (event) => openDefaultPanel(event.currentTarget, null));
    remove.setAttribute("aria-label", `Remove ${account.email}`);
    buttons.append(remove);
  }
  item.append(about, buttons);
  return item;
}

// Make Default (a confirmed email given), or Remove on the Default (none given: a confirmed one is picked to take its
// place). Both need the password (an account without one, a recent sign-in), and the old Default gets a note.
function openDefaultPanel(origin, email) {
  const removing = !email;
  const confirmed = otherEmails.filter(entry => entry.verified).map(entry => entry.email);
  const old = account.email;
  BudgetUI.openPanel({
    origin,
    title: removing ? "Remove Your Default" : "Make Default",
    build(form, panel) {
      let pick = null;
      if (removing && confirmed.length > 1) {
        pick = BudgetUI.selectField({ label: "Your new Default", options: confirmed, value: confirmed[0], hint: "Password reset links will go here." });
        form.append(pick.el, BudgetUI.element("p", "panelHint", `${old} will be removed: it won't sign in to your account anymore.`));
      } else {
        const kept = account.emailVerified
          ? `${old} stays as another email of yours (it still signs in).`
          : `${old} isn't verified, so it's removed.`;
        form.append(BudgetUI.element("p", "", removing
          ? `${confirmed[0]} becomes your Default, so password reset links go there, and ${old} is removed: it won't sign in to your account anymore.`
          : `Password reset links will go to ${email}. ${kept}`));
      }
      let password = null;
      if (account.hasPassword !== false) {
        password = BudgetUI.textField({ label: "Your password" });
        password.input.type = "password";
        password.input.autocomplete = "current-password";
        password.input.required = true;
        form.append(password.el);
      }
      form.append(BudgetUI.buttonRow([
        { label: removing ? "Remove" : "Make Default", kind: removing ? "danger" : "primary", type: "submit" },
        { label: "Cancel", onClick: () => panel.close() }
      ]));
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        panel.setError("");
        panel.setBusy(true);
        const result = await budgetApi("/api/account/email/default", {
          email: pick ? pick.value() : email || confirmed[0],
          ...(password ? { password: password.input.value } : {}),
          drop: removing
        });
        panel.setBusy(false);
        if (!result.ok || !result.data) return panel.setError(accountError(result, "Couldn't change your Default. Please try again."));
        panel.close();
        const { emails, ...info } = result.data;
        account = info;
        otherEmails = emails;
        renderAccount();
        focusEmail(account.email);
        const noted = account.canEmail ? ` We emailed ${old} a note about it.` : "";
        BudgetUI.showToast(removing
          ? `${old} was removed, and ${account.email} is your Default now.${noted}`
          : `${account.email} is your Default now, so password reset links go there.${noted}`);
      });
    }
  });
}

// One other email: confirmed or waiting, Send Again (waiting), Make Default (confirmed), and Remove
function otherEmailItem(entry) {
  const item = BudgetUI.element("li", "sheetEmailItem");
  const about = BudgetUI.element("div", "sheetEmailAbout");
  about.append(
    BudgetUI.noTranslate(BudgetUI.element("strong", "", entry.email)),
    BudgetUI.element("span", "panelHint", entry.verified
      ? "Confirmed: it signs in, and spreadsheets it shares can be connected."
      : "Waiting: open the link we emailed it (check its spam folder too).")
  );
  const buttons = BudgetUI.element("div", "sheetEmailButtons");
  if (!entry.verified) {
    const again = settingsButton("Send Again", "", () => sendOtherEmailLink(entry.email, again));
    again.setAttribute("aria-label", `Send Again to ${entry.email}`);
    buttons.append(again);
  } else {
    const make = settingsButton("Make Default", "", (event) => openDefaultPanel(event.currentTarget, entry.email));
    make.setAttribute("aria-label", `Make Default, ${entry.email}`);
    buttons.append(make);
  }
  const remove = settingsButton("Remove", "danger", () => removeOtherEmail(entry, remove));
  remove.setAttribute("aria-label", `Remove ${entry.email}`);
  buttons.append(remove);
  item.append(about, buttons);
  return item;
}

// Add Email: the email, then Send Link
function openOtherEmailPanel(origin) {
  BudgetUI.openPanel({
    origin,
    size: "large",
    title: "Add Email",
    build(form, panel) {
      const email = BudgetUI.textField({
        label: "Email",
        placeholder: "you@gmail.com",
        hint: `Another email of yours. We'll email it a link: open it, and the email signs in to your account too, and spreadsheets its Google account shares with ${SHARING_EMAIL} can be connected.`
      });
      email.input.type = "email";
      email.input.autocomplete = "email";
      email.input.spellcheck = false;
      email.input.maxLength = LIMITS.email;
      form.append(email.el, BudgetUI.buttonRow([
        { label: "Send Link", kind: "primary", type: "submit" },
        { label: "Cancel", onClick: () => panel.close() }
      ]));
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        panel.setError("");
        const typed = email.input.value.trim();
        if (!typed) return panel.setError("Type the email to add.");
        panel.setBusy(true);
        const result = await budgetApi("/api/sheets/emails/add", { email: typed });
        panel.setBusy(false);
        if (!result.ok || !result.data) return panel.setError(accountError(result, "Couldn't send the link. Please try again."));
        panel.close();
        showOtherEmails(result.data);
      });
    }
  });
}

// Send Again: a new link to an email that's waiting (the one sent before stops working)
async function sendOtherEmailLink(email, button) {
  const focused = document.activeElement === button;
  button.disabled = true;
  const result = await budgetApi("/api/sheets/emails/add", { email });
  button.disabled = false;
  if (!result.ok || !result.data) return BudgetUI.showToast(accountError(result, "Couldn't send the link. Please try again."), true);
  showOtherEmails(result.data);
  if (focused) focusEmail(email, "Send Again");
}

// The list after adding one (or sending its link again), and what happened
function showOtherEmails(data) {
  otherEmails = data.emails;
  renderEmails();
  BudgetUI.showToast(data.alreadyVerified
    ? "That email is already confirmed."
    : `Link sent to ${data.sent}. Open it within 24 hours (if it isn't in that inbox, check its spam folder), and that email signs in to your account too.`);
}

// Remove (after asking): it can't sign in anymore, and its spreadsheets aren't read for this account
async function removeOtherEmail(entry, button) {
  const what = entry.verified
    ? `It won't sign in to your account anymore, and spreadsheets it shares with ${SHARING_EMAIL} won't be read for you (ones anyone with the link can view still are).`
    : "The link we sent it stops working.";
  if (!window.confirm(`Remove ${entry.email}? ${what}`)) return;
  const focused = document.activeElement === button;
  const at = [...document.getElementById("emailList").children].indexOf(button.closest("li"));
  button.disabled = true;
  const result = await budgetApi("/api/sheets/emails/remove", { email: entry.email });
  if (!result.ok || !result.data) {
    button.disabled = false;
    return BudgetUI.showToast(accountError(result, "Couldn't remove that email. Please try again."), true);
  }
  otherEmails = result.data.emails;
  renderEmails();
  if (focused) focusEmail(null, "", at);
  BudgetUI.showToast(`${entry.email} was removed.`);
}

// The list was drawn again after a change made from it: the keyboard goes back to the email's row (its button with that
// name, or its first), or, with the email gone, to the row that took its place, so it isn't left at the top of the page
function focusEmail(email, label, at = 0) {
  const items = [...document.getElementById("emailList").children];
  const item = items.find(li => li.querySelector("strong")?.textContent === email) || items[Math.min(at, items.length - 1)];
  const buttons = item ? [...item.querySelectorAll("button")] : [];
  const target = buttons.find(button => button.textContent === label) || buttons[0] || document.querySelector("#emailList button") || document.getElementById("addOtherEmailButton");
  target.focus({ preventScroll: true });
  if (document.activeElement !== target) document.querySelector("main")?.focus({ preventScroll: true });
}

// Back on this page after opening a link (another tab or app): check whether a waiting email is confirmed now
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !otherEmails || !otherEmails.some(entry => !entry.verified)) return;
  const waiting = new Set(otherEmails.filter(entry => !entry.verified).map(entry => entry.email));
  const result = await budgetApi("/api/sheets/emails");
  if (!result.ok || !Array.isArray(result.data?.emails)) return;
  otherEmails = result.data.emails;
  renderEmails();
  const confirmed = otherEmails.filter(entry => entry.verified && waiting.has(entry.email)).map(entry => entry.email);
  if (confirmed.length > 0) {
    BudgetUI.showToast(`${confirmed.join(" and ")} ${confirmed.length === 1 ? "is" : "are"} confirmed, so ${confirmed.length === 1 ? "it signs" : "they sign"} in to your account now.`);
  }
});

//#endregion

// =====================================================================
// #region SIGNED-IN DEVICES (Quick Budget icons and their balances, Sign Out Everywhere)
// =====================================================================

// Whether Quick Budget icons show balances: In Bank today, the lowest it gets, and the Equity accounts' balances (a
// setting of the account, so every icon follows it; off, they show the accounts' names only)
function renderQuickBalances() {
  const toggle = document.getElementById("quickBalancesSwitch");
  toggle.checked = account.quickBalances !== false;
  document.getElementById("quickBalancesNote").textContent = toggle.checked
    ? "Quick Budget icons show In Bank today, the lowest it gets, and your Equity accounts' balances."
    : "Off: Quick Budget icons don't show In Bank or any balances, just your Equity accounts' names (to pick one).";
}

// The switch was flipped: saved with the account (the icons follow it the next time they're opened or add an entry)
async function setQuickBalances(toggle) {
  const on = toggle.checked;
  toggle.disabled = true;
  const result = await budgetApi("/api/account/quick-balances", { on });
  toggle.disabled = false;
  if (result.ok && result.data) {
    account = result.data;
    BudgetUI.showToast(on ? "Quick Budget icons show balances again." : "Quick Budget icons don't show balances now.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't change that. Please try again."), true);
  }
  renderQuickBalances();
}

// Whether Quick Calendar icons have Full Editing (a setting of the account, so every icon follows it): what they add goes
// straight on the calendar, and the entries there change and delete as on Home. Off, what they add waits to join it.
function renderQuickcalEdit() {
  const toggle = document.getElementById("quickcalEditSwitch");
  toggle.checked = account.quickcalEdit !== false;
  document.getElementById("quickcalEditNote").textContent = toggle.checked
    ? "Quick Calendar icons work like a calendar app: what they add goes straight on your calendar, and its entries can be changed and deleted there, like on Home."
    : "Off: what Quick Calendar icons add waits to join your calendar until Prismal Planning opens, and the entries already on it only show there.";
}

// The switch was flipped: saved with the account (an icon's page follows it the next time it reads the calendar)
async function setQuickcalEdit(toggle) {
  const on = toggle.checked;
  toggle.disabled = true;
  const result = await budgetApi("/api/account/quickcal-edit", { on });
  toggle.disabled = false;
  if (result.ok && result.data) {
    account = result.data;
    BudgetUI.showToast(on ? "Quick Calendar icons can change your calendar now." : "Quick Calendar icons only add entries now, which wait to join your calendar.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't change that. Please try again."), true);
  }
  renderQuickcalEdit();
}

// How many Quick Budget icons work, with Turn Off Icons while there are any
function renderQuickIcons() {
  const status = document.getElementById("quickIconStatus");
  const buttons = document.getElementById("quickIconButtons");
  buttons.replaceChildren();
  const count = account.quickIcons || 0;
  if (count === 0) {
    status.textContent = "Quick Budget icons: none right now.";
    return;
  }
  status.textContent = `Quick Budget icons: ${count} on home screens. Each one can add entries without signing in, see your Equity accounts (for its account picker) and, unless they're off below, In Bank today, the lowest it gets, and the accounts' balances, and keep your prisms, but nothing else.`;
  buttons.append(settingsButton(count === 1 ? "Turn Off The Icon" : "Turn Off Icons", "danger", turnOffQuickIcons));
}

// Turn Off Icons (after asking): every Quick Budget icon stops working
async function turnOffQuickIcons(event) {
  const count = account.quickIcons;
  if (!window.confirm(`Turn off ${count === 1 ? "your Quick Budget icon" : `all ${count} of your Quick Budget icons`}? ${count === 1 ? "It stops" : "They stop"} working right away (entries already made with ${count === 1 ? "it" : "them"} still get added). You can make a new one here.`)) return;
  const focused = document.activeElement === event.currentTarget;
  event.currentTarget.disabled = true;
  const result = await budgetApi("/api/quick/off", {});
  if (result.ok && result.data) {
    account.quickIcons = 0;
    BudgetUI.showToast(count === 1 ? "Your Quick Budget icon is off." : "Your Quick Budget icons are off.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't turn off the icons. Please try again."), true);
  }
  renderQuickIcons();
  if (focused) focusIconRow("quickIcon");
}

// How many Snapshot icons work (the no-login ones Snapshot's Add To Home Screen makes), with Turn Off while there are any
function renderSnapshotIcons() {
  const status = document.getElementById("snapshotIconStatus");
  const buttons = document.getElementById("snapshotIconButtons");
  buttons.replaceChildren();
  const count = account.snapshotIcons || 0;
  if (count === 0) {
    status.textContent = "Snapshot icons: none right now.";
    return;
  }
  status.textContent = `Snapshot icons: ${count} on home screens. Each one shows a budget's Snapshot, and what its cards are worked out from (its entries, History, accounts, and the rest), to anyone who has it, with no login. They can't change anything.`;
  buttons.append(settingsButton(count === 1 ? "Turn Off The Snapshot Icon" : "Turn Off Snapshot Icons", "danger", turnOffSnapshotIcons));
}

// Turn Off Snapshot Icons (after asking): every Snapshot icon stops working
async function turnOffSnapshotIcons(event) {
  const count = account.snapshotIcons;
  if (!window.confirm(`Turn off ${count === 1 ? "your Snapshot icon" : `all ${count} of your Snapshot icons`}? ${count === 1 ? "It stops" : "They stop"} working right away. You can make a new one here.`)) return;
  const focused = document.activeElement === event.currentTarget;
  event.currentTarget.disabled = true;
  const result = await budgetApi("/api/snapshot/off", {});
  if (result.ok && result.data) {
    account.snapshotIcons = 0;
    BudgetUI.showToast(count === 1 ? "Your Snapshot icon is off." : "Your Snapshot icons are off.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't turn off the icons. Please try again."), true);
  }
  renderSnapshotIcons();
  if (focused) focusIconRow("snapshotIcon");
}

// How many Quick Lists icons work (the no-login ones the Lists page's Quick Lists button makes), with Turn Off while there
// are any
function renderListIcons() {
  const status = document.getElementById("listIconStatus");
  const buttons = document.getElementById("listIconButtons");
  buttons.replaceChildren();
  const count = account.listIcons || 0;
  if (count === 0) {
    status.textContent = "Quick Lists icons: none right now.";
    return;
  }
  status.textContent = `Quick Lists icons: ${count} on home screens. Each one shows a budget's lists, and changes them, for anyone who has it, with no login.`;
  buttons.append(settingsButton(count === 1 ? "Turn Off The Quick Lists Icon" : "Turn Off Quick Lists Icons", "danger", turnOffListIcons));
}

// Turn Off Quick Lists Icons (after asking): every Quick Lists icon stops working
async function turnOffListIcons(event) {
  const count = account.listIcons;
  if (!window.confirm(`Turn off ${count === 1 ? "your Quick Lists icon" : `all ${count} of your Quick Lists icons`}? ${count === 1 ? "It stops" : "They stop"} working right away. You can make a new one here.`)) return;
  const focused = document.activeElement === event.currentTarget;
  event.currentTarget.disabled = true;
  const result = await budgetApi("/api/lists/off", {});
  if (result.ok && result.data) {
    account.listIcons = 0;
    BudgetUI.showToast(count === 1 ? "Your Quick Lists icon is off." : "Your Quick Lists icons are off.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't turn off the icons. Please try again."), true);
  }
  renderListIcons();
  if (focused) focusIconRow("listIcon");
}

// Turn Off had the keyboard: it goes to the row's new button (the icons are still on), or to its words saying they're off
function focusIconRow(row) {
  (document.querySelector(`#${row}Buttons button`) || document.getElementById(`${row}Status`)).focus({ preventScroll: true });
}

// Every device and browser (this one too) is signed out, and Quick Budget, Quick Calendar, Quick Lists, and Snapshot
// icons and outside apps' keys stop
async function signOutEverywhere(event) {
  if (!window.confirm("Sign out every device and browser, this one too? Your Quick Budget, Quick Calendar, Quick Lists, and Snapshot icons and your outside apps' keys will stop working, and you'll sign in again here.")) return;
  const button = event.currentTarget;
  button.disabled = true;
  const result = await budgetApi("/api/account/sign-out-everywhere", {});
  if (!result.ok) {
    button.disabled = false;
    BudgetUI.showToast(accountError(result, "Couldn't sign out everywhere. Please try again."), true);
    return;
  }
  workspaceLoaded = false; // Nothing more to save (and leaving doesn't ask about it)
  clearSignedInData();
  try { sessionStorage.setItem("prismal_signed_out", "everywhere"); } catch (e) {} // The login page says so
  transitionTo("/login.html", true, "right");
}

//#endregion

// =====================================================================
// #region YOUR DATA AND PRIVACY (Download My Data, analytics on this device)
// =====================================================================

// Everything stored for the account, saved as a JSON file
async function downloadMyData(event) {
  const button = event?.currentTarget || document.getElementById("downloadDataButton");
  button.disabled = true;
  const result = await budgetApi("/api/account/export");
  button.disabled = false;
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't get your data. Please try again."), true);
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" }));
  link.download = `prismal-budget-${account.username.replace(/[^\p{L}\p{N}._-]+/gu, "-")}-${formatToYMD(today)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  BudgetUI.showToast("Your data is downloading.");
}

// Upload A Backup: the file picked is read on this device (see BACKUPS in Process Budget.js), then its window asks what
// happens, part by part
async function readBackupFile(event) {
  const input = event.currentTarget;
  const file = input.files && input.files[0];
  input.value = ""; // (Picking the same file again reads it again)
  if (!file) return;
  if (!workspaceLoaded) return BudgetUI.showToast("Your budget is still loading. Try again in a moment.", true);
  if (file.size > BACKUP_MAX_BYTES) return BudgetUI.showToast("That file is too big to be one Download My Data saved.", true);
  let backup;
  let text = "";
  try {
    text = await file.text();
    backup = readBackup(text);
  } catch (error) {
    if (!(error instanceof BudgetInputError)) console.error("Couldn't read the backup:", error);
    return BudgetUI.showToast(error instanceof BudgetInputError ? error.message : "That file couldn't be read.", true);
  }
  // (A file with more than one budget reads another one when it's picked)
  openBackupPanel(document.getElementById("uploadBackupButton"), backup, (which) => readBackup(text, which));
}

// What each choice does, for Upload A Backup's window
const BACKUP_CHOICE_WORDS = [
  { key: "current", label: "Prefer Current Data", help: "keeps yours where the two clash, and adds the rest from the backup" },
  { key: "uploaded", label: "Prefer Uploaded Data", help: "the same, but the backup's wins where they clash" },
  { key: "remove", label: "Remove Current Data", help: "puts the backup's in place of yours" }
];

// Upload A Backup's window: whose backup it is, which of its budgets (when it has more than one; reread(which) reads
// another), then each part of that budget it has (what the backup and the open budget each have, and how many clash), each
// with its three choices (Set All picks one for every part). A part the budget has none of yet just takes the backup's.
// It goes into the budget that's open. Undo can't take an upload back, so it offers Download My Data first.
function openBackupPanel(origin, backup, reread) {
  const plans = backupPlans(backup);
  BudgetUI.openPanel({
    origin,
    size: "large",
    title: "Upload A Backup",
    help: "backup",
    build(form, panel) {
      const { username, downloaded } = backup.from;
      const when = downloaded ? ` from ${showDate(createSafeMidnight(downloaded))}` : "";
      form.append(BudgetUI.element("p", "panelText", `This is ${username ? `${username}'s` : "a"} Download My Data file${when}. It goes into the budget that's open here${budgetInfo ? `, ${budgetInfo.name}` : ""}.`));
      if (backup.budgets.length > 1) {
        const pick = BudgetUI.selectField({ label: "Budget from the file", options: backup.budgets.map((name, index) => ({ value: String(index), label: name })), value: String(backup.which) });
        pick.input.addEventListener("change", () => {
          try {
            openBackupPanel(origin, reread(Number(pick.input.value)), reread);
          } catch (error) {
            panel.setError(error instanceof BudgetInputError ? error.message : "That budget couldn't be read from the file.");
          }
        });
        form.append(pick.el);
      }
      if (plans.length === 0) {
        form.append(BudgetUI.element("p", "panelText", "It has nothing to bring back."), BudgetUI.buttonRow([{ label: "Close", onClick: () => panel.close() }]));
        return;
      }
      const help = BudgetUI.element("ul", "backupHelp");
      for (const choice of BACKUP_CHOICE_WORDS) {
        const item = BudgetUI.element("li");
        item.append(BudgetUI.element("strong", "", choice.label), ` ${choice.help}.`);
        help.append(item);
      }
      form.append(BudgetUI.element("p", "panelText", "For each part of your budget it has, pick what happens where the backup and your budget both have something:"), help);

      const choices = {};
      const pickers = [];
      const setAll = BudgetUI.segmented(BACKUP_CHOICE_WORDS, "", (key) => {
        for (const picker of pickers) {
          picker.set(key);
          choices[picker.id] = key;
        }
      });
      setAll.el.classList.add("backupChoices");
      form.append(BudgetUI.field("Set All", setAll.el));

      const list = BudgetUI.element("div", "backupParts");
      for (const part of plans) {
        const box = BudgetUI.element("div", "backupPart");
        const clash = part.clashes > 0 ? `, and ${part.clashes} ${part.clashes === 1 ? "clashes" : "clash"}` : "";
        box.append(BudgetUI.element("h4", "backupPartName", part.name), BudgetUI.element("p", "panelHint", `The backup has ${part.uploaded} ${part.noun}; your budget has ${part.current}${clash}.`));
        if (part.current === 0) {
          choices[part.id] = "uploaded";
          box.append(BudgetUI.element("p", "panelHint", "Your budget has none yet, so the backup's are added."));
        } else {
          const picker = BudgetUI.segmented(BACKUP_CHOICE_WORDS, "", (key) => { choices[part.id] = key; });
          picker.el.classList.add("backupChoices");
          picker.el.setAttribute("aria-label", part.name);
          pickers.push({ id: part.id, set: picker.set });
          box.append(picker.el);
        }
        list.append(box);
      }
      form.append(list);

      const keep = BudgetUI.element("p", "panelHint", "Undo can't take an upload back. To keep a copy of your budget as it is now, download your data first.");
      form.append(keep, BudgetUI.buttonRow([
        { label: "Upload Backup", kind: "primary", type: "submit" },
        { label: "Download My Data", onClick: () => downloadMyData() },
        { label: "Cancel", onClick: () => panel.close() }
      ]));

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const missing = plans.filter(part => !choices[part.id]).map(part => part.name);
        if (missing.length > 0) return panel.setError(`Pick what happens for ${missing.join(", ")}.`);
        const removed = plans.filter(part => choices[part.id] === "remove" && part.current > 0).map(part => part.name);
        if (removed.length > 0 && !window.confirm(`Remove your current ${removed.join(", ")}, and put the backup's in their place?`)) return;
        const result = await BudgetUI.submit(panel, () => uploadBackup(backup, choices));
        if (result.ok) BudgetUI.showToast("Your backup is in your budget now.");
      });
    }
  });
}

// Google Analytics loads only when this device hasn't turned it off and the browser doesn't ask sites
// not to track it (see Analytics.js)
function renderAnalytics() {
  const status = document.getElementById("analyticsStatus");
  const buttons = document.getElementById("analyticsButtons");
  buttons.replaceChildren();
  let deviceOff = false;
  try { deviceOff = localStorage.getItem("prismal_analytics") === "off"; } catch (e) {}
  const browserSaysNo = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1" || window.doNotTrack === "1";
  if (browserSaysNo) {
    status.textContent = "Off: this browser asks sites not to track it (Global Privacy Control or Do Not Track), so Google Analytics never loads here.";
  } else if (deviceOff) {
    status.textContent = "Off for this device. Google Analytics doesn't load here.";
    buttons.append(settingsButton("Turn On", "primary", () => setAnalytics(true)));
  } else {
    status.textContent = "On. Google Analytics counts page visits, which helps improve Prismal Planning. It never sees your budget, and links' private codes are left out. You can turn it off for this device.";
    buttons.append(settingsButton("Turn Off", "danger", () => setAnalytics(false)));
  }
}

// Analytics on or off for this device
function setAnalytics(on) {
  try {
    if (on) localStorage.removeItem("prismal_analytics");
    else localStorage.setItem("prismal_analytics", "off");
  } catch (e) {}
  // Off stops it on this page right away; on starts with the next page
  if (!on && window.ANALYTICS_ID) window[`ga-disable-${window.ANALYTICS_ID}`] = true;
  BudgetUI.showToast(on ? "Analytics is on for this device, starting with the next page." : "Analytics is off for this device.");
  renderAnalytics();
}

//#endregion

// =====================================================================
// #region PASSKEYS (Face ID, Touch ID, Windows Hello)
// =====================================================================

// On or off, the account's passkeys, and the form that adds one. Off keeps the passkeys but they
// can't sign in. With none yet, adding the first one is what turns it on.
function renderPasskeys() {
  const status = document.getElementById("passkeyStatus");
  const buttons = document.getElementById("passkeyButtons");
  const list = document.getElementById("passkeyList");
  const form = document.getElementById("passkeyForm");
  buttons.replaceChildren();
  list.replaceChildren();
  if (!passkeyInfo) {
    status.textContent = passkeyLoadStatus === 404
      ? "Passkeys aren't set up on the server yet."
      : "Couldn't load your passkeys. Please refresh to try again.";
    list.hidden = true;
    form.hidden = true;
    return;
  }

  const count = passkeyInfo.passkeys.length;
  if (passkeyInfo.on) {
    status.textContent = "On. Sign in with any passkey below instead of typing your password. Your password keeps working too.";
    buttons.append(settingsButton("Turn Off", "danger", () => turnPasskeys(false)));
  } else if (count > 0) {
    status.textContent = "Off. Your passkeys are kept, but they can't sign you in until you turn this back on. Resetting your password turns it off too, so first make sure each passkey below is yours.";
    buttons.append(settingsButton("Turn On", "primary", () => turnPasskeys(true)));
  } else {
    status.textContent = "Off. Turn it on to sign in with Face ID, Touch ID, Windows Hello, a fingerprint, or your device's PIN instead of typing your password. Your password keeps working too, and your face or fingerprint never leaves your device.";
  }

  list.hidden = count === 0;
  passkeyInfo.passkeys.forEach(passkey => list.append(passkeyItem(passkey)));

  form.hidden = false;
  const hint = document.getElementById("passkeyFormHint");
  document.getElementById("passkeyFields").hidden = !Passkeys.usable;
  if (!Passkeys.usable) {
    hint.textContent = Passkeys.onIpAddress
      ? Passkeys.IP_ADDRESS_TEXT
      : "This browser can't make passkeys. Try a newer browser, or add one from another device.";
    return;
  }
  // (An account without a password doesn't type one: Confirm It's You covers it)
  const steps = account && account.hasPassword === false
    ? "confirm with your face, fingerprint, or PIN when your device asks"
    : "enter your password, then confirm with your face, fingerprint, or PIN when your device asks";
  hint.textContent = count === 0
    ? `Turning it on makes a passkey for this device: ${steps}.`
    : `Add a passkey for another device or password manager: ${steps}.`;
  document.getElementById("passkeyAddButton").textContent = count === 0 ? "Turn On" : "Add Passkey";
  const nameInput = document.getElementById("passkeyName");
  nameInput.maxLength = LIMITS.passkeyName;
  if (!nameInput.value) nameInput.value = Passkeys.deviceName();
}

// One passkey: its name, when it was added and last used, and Remove
function passkeyItem(passkey) {
  const item = BudgetUI.element("li", "passkeyItem");
  const about = BudgetUI.element("div", "passkeyAbout");
  const details = [`Added ${formatDay(passkey.createdAt)}`, passkey.lastUsedAt ? `last used ${formatDay(passkey.lastUsedAt)}` : "not used yet"];
  if (passkey.synced) details.push("synced across your devices");
  if (passkey.site !== location.hostname) details.push(`made on ${passkey.site}`); // Only works there
  about.append(BudgetUI.element("strong", "", passkey.name), BudgetUI.element("span", "panelHint", details.join(" · ")));
  item.append(about, settingsButton("Remove", "danger", () => removePasskey(passkey)));
  return item;
}

// The form: check the password, have the device make a passkey, then save it
async function addPasskey(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = document.getElementById("passkeyAddButton").textContent;
  const name = document.getElementById("passkeyName").value.trim() || Passkeys.deviceName();
  // A challenge already checked against the password starts the device's check right away (Safari
  // wants that to happen right after the tap), so trying again doesn't wait on the server
  const hadToWait = !passkeyAdd || Date.now() - passkeyAdd.at >= Passkeys.FRESH_MS;
  if (hadToWait) {
    setFormBusy(form, true);
    const result = await budgetApi("/api/passkey/add/options", { password: document.getElementById("passkeyPassword").value });
    setFormBusy(form, false);
    if (!result.ok || !result.data || !result.data.options) {
      BudgetUI.showToast(accountError(result, "Couldn't start adding the passkey. Please try again."), true);
      return;
    }
    passkeyAdd = { options: result.data.options, at: Date.now() };
  }

  let credential;
  const started = Date.now();
  try {
    credential = await navigator.credentials.create({ publicKey: Passkeys.addRequest(passkeyAdd.options) });
  } catch (error) {
    if (error.name === "InvalidStateError") passkeyAdd = null;
    console.warn("The device didn't make a passkey:", error);
    // Refused at once after waiting on the server: the browser (like Safari) only opens its passkey sheet right in
    // a tap, and the next tap starts it right away (its challenge is ready now)
    if (hadToWait && error.name === "NotAllowedError" && Date.now() - started < Passkeys.INSTANT_MS) {
      BudgetUI.showToast(`One more step: press ${button} again, and your device will ask for your face, fingerprint, or PIN.`);
      return;
    }
    const message = Passkeys.problem(error, true);
    if (message) BudgetUI.showToast(error.name === "NotAllowedError" ? `${message} Press ${button} to try again.` : message, true);
    return;
  }
  passkeyAdd = null;
  setFormBusy(form, true);
  const result = await budgetApi("/api/passkey/add", { name, credential: Passkeys.addAnswer(credential) });
  setFormBusy(form, false);
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't add the passkey. Please try again."), true);
    return;
  }
  Passkeys.rememberLast(credential); // The login page tries it by itself next time (when it's on this device)
  passkeyInfo = result.data;
  form.reset();
  renderPasskeys();
  // The API emails the account a note whenever a passkey is added
  const noted = account.email && account.canEmail ? " We emailed you a note about it." : "";
  BudgetUI.showToast(`Passkey added: ${passkeyInfo.added}. Passkey sign-in is on.${noted}`);
}

// Passkey sign-in on or off for the account
async function turnPasskeys(on) {
  document.querySelectorAll("#passkeyButtons button").forEach(button => { button.disabled = true; });
  const result = await budgetApi("/api/passkey/turn", { on });
  if (result.ok && result.data) {
    passkeyInfo = result.data;
    BudgetUI.showToast(on ? "Passkey sign-in is on." : "Passkey sign-in is off. Your passkeys are kept for when you turn it back on.");
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't change passkey sign-in. Please try again."), true);
  }
  renderPasskeys();
}

// Remove a passkey (after asking), and tell the browser it's gone where it can
async function removePasskey(passkey) {
  if (!window.confirm(`Remove the passkey "${passkey.name}"? It won't be able to sign in anymore. To clear it off the device too, delete it in that device's passwords (or passkeys) settings.`)) return;
  document.querySelectorAll("#passkeyList button").forEach(button => { button.disabled = true; });
  const result = await budgetApi("/api/passkey/remove", { id: passkey.id });
  if (result.ok && result.data) {
    passkeyInfo = result.data;
    Passkeys.syncList(passkeyInfo.userHandle, passkeyInfo.passkeys); // Browsers that support it stop offering it
    Passkeys.forgetLast(passkey.id); // The login page doesn't try it by itself anymore
    BudgetUI.showToast(`Passkey removed: ${passkey.name}.`);
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't remove the passkey. Please try again."), true);
  }
  renderPasskeys();
}

// A stored time (ms) -> "Oct 5, 2026"
function formatDay(time) {
  return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

//#endregion

// =====================================================================
// #region OUTSIDE APPS (keys for the web API; How It Works: Outside Apps)
// =====================================================================
// A key lets another app, a script, or an agent someone sets up use one budget, and the calendars seen with it, through
// /api/v1/ (outside.js in the API). Each one is made here with the password, for the budget picked and with what it can
// do, and shown only that once (the server keeps only its hash). The list has each one's name, what it can do, its
// budget, and when it was made and last used, with Revoke. A new password and Sign Out Everywhere stop them all.

// What a key can do, as the rest of a sentence ("It can only read")
const OUTSIDE_CAN = { read: "only read", add: "read and add", full: "read, add, change, and delete" };
const OUTSIDE_ACCESS_NOTES = {
  read: "It can read the budget's days and accounts, the entries waiting on Home, the calendars you see with the budget open, and its lists.",
  add: "It can read, and add budget entries, calendar entries, and list items. Budget entries it adds wait on Home for you to add or delete.",
  full: "It can read and add, change and delete calendar entries and list items, and change or delete the budget entries it added while they still wait on Home."
};

// The keys, and the form that makes one (once the account and its keys are in)
function renderOutside() {
  const status = document.getElementById("outsideStatus");
  const list = document.getElementById("outsideList");
  const form = document.getElementById("outsideForm");
  list.replaceChildren();
  if (!outsideKeys) {
    status.textContent = outsideLoadStatus === 404
      ? "Outside apps aren't set up on the server yet."
      : "Couldn't load your keys. Please refresh to try again.";
    list.hidden = true;
    form.hidden = true;
    return;
  }
  const count = outsideKeys.length;
  status.textContent = count === 0 ? "No keys yet." : count === 1 ? "1 key works right now." : `${count} keys work right now.`;
  list.hidden = count === 0;
  outsideKeys.forEach(key => list.append(outsideItem(key)));
  form.hidden = false;
  document.getElementById("outsideName").maxLength = LIMITS.outsideKeyName;
  const noted = account && account.email && account.canEmail ? " We email you a note whenever one is made." : "";
  document.getElementById("outsideFormHint").textContent = count >= LIMITS.outsideKeys
    ? `You have ${LIMITS.outsideKeys} keys, the most there can be: making another stops the oldest one, "${outsideKeys[count - 1].name}".${noted}`
    : `You can have up to ${LIMITS.outsideKeys}.${noted}`;
  renderOutsideBudgets();
}

// One key: its name, what it can do, its budget, when it was made and last used, and Revoke
function outsideItem(key) {
  const item = BudgetUI.element("li", "passkeyItem");
  const about = BudgetUI.element("div", "passkeyAbout");
  const details = [`Can ${OUTSIDE_CAN[key.access] || OUTSIDE_CAN.read}`];
  if (key.budget) details.push(`in ${key.budget}`);
  details.push(`made ${formatDay(key.madeAt)}`, key.lastUsedAt ? `last used ${formatDay(key.lastUsedAt)}` : "not used yet");
  about.append(BudgetUI.element("strong", "", key.name), BudgetUI.element("span", "panelHint", details.join(" · ")));
  item.append(about, settingsButton("Revoke", "danger", () => revokeOutsideKey(key)));
  return item;
}

// With more than one budget, which one a new key is for (the one that's open, to start, then the last one picked)
function renderOutsideBudgets() {
  const select = document.getElementById("outsideBudget");
  const budgets = budgetList ? budgetList.budgets : [];
  const kept = select.value || String(budgetList ? budgetList.current : "");
  document.getElementById("outsideBudgetField").hidden = budgets.length < 2;
  select.replaceChildren(...budgets.map(budget => new Option(budget.owned ? budget.name : `${budget.name} (from ${budget.owner})`, String(budget.id))));
  if (budgets.some(budget => String(budget.id) === kept)) select.value = kept;
  renderOutsideAccess();
}

// The budget picked (or the only one), or null before the list is in (the server makes it for the first budget then)
function outsideBudget() {
  const value = document.getElementById("outsideBudget").value;
  return (budgetList && budgetList.budgets.find(budget => String(budget.id) === value)) || null;
}

// What the access picked lets the key do. A budget shared to look at (no Can Edit) only gets a key that reads.
function renderOutsideAccess() {
  const access = document.getElementById("outsideAccess");
  const budget = outsideBudget();
  const lookOnly = !!budget && budget.canEdit === false;
  for (const option of access.options) option.disabled = lookOnly && option.value !== "read";
  if (lookOnly) access.value = "read";
  document.getElementById("outsideAccessNote").textContent = lookOnly
    ? `${budget.name} was shared with you to look at, so a key for it can only read. ${OUTSIDE_ACCESS_NOTES.read}`
    : OUTSIDE_ACCESS_NOTES[access.value] || OUTSIDE_ACCESS_NOTES.read;
}

// Make A Key: with the password (an account without one needs a recent sign-in: Confirm It's You), then shown once
async function makeOutsideKey(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const name = document.getElementById("outsideName").value.trim();
  const access = document.getElementById("outsideAccess").value;
  const budget = outsideBudget();
  if (outsideKeys.length >= LIMITS.outsideKeys
    && !window.confirm(`You have ${LIMITS.outsideKeys} keys, the most there can be. Making another stops the oldest one, "${outsideKeys[outsideKeys.length - 1].name}", right away. Make it?`)) return;
  setFormBusy(form, true);
  const result = await budgetApi(budget ? `/api/outside/key?budget=${budget.id}` : "/api/outside/key", { name, access, password: document.getElementById("outsidePassword").value });
  setFormBusy(form, false);
  if (!result.ok || !result.data || !result.data.key) {
    BudgetUI.showToast(accountError(result, "Couldn't make the key. Please try again."), true);
    return;
  }
  outsideKeys = result.data.keys;
  document.getElementById("outsideName").value = "";
  document.getElementById("outsidePassword").value = "";
  document.getElementById("outsideAccess").value = "read"; // (The next one starts at the least it can do again)
  renderOutside();
  showNewKey(result.data.key, (outsideKeys[0] && outsideKeys[0].name) || name, access, budget);
  const noted = account.email && account.canEmail ? " We emailed you a note about it." : "";
  BudgetUI.showToast(`Key made. Copy it now: it's shown only this once.${noted}`);
}

// The new key, shown until Done (or the page is left), with Copy Key
function showNewKey(key, name, access, budget) {
  const where = budget ? ` in ${budget.name}` : "";
  const note = document.getElementById("outsideNewKeyNote");
  note.textContent = `Here's the key for "${name}". Copy it into the app now: it's shown only this once. Anyone who has it can ${OUTSIDE_CAN[access]}${where}, so keep it as safe as a password.`;
  document.getElementById("outsideKeyValue").value = key;
  document.getElementById("outsideNewKey").hidden = false;
  note.focus({ preventScroll: true });
  note.scrollIntoView({ block: "center", behavior: window.lessMotion() ? "auto" : "smooth" });
}

// Copy Key (or select it where copying isn't allowed)
async function copyOutsideKey() {
  const input = document.getElementById("outsideKeyValue");
  try {
    await navigator.clipboard.writeText(input.value);
    BudgetUI.showToast("Key copied.");
  } catch (err) {
    input.select();
    BudgetUI.showToast("Copy the selected key.", true);
  }
}

// Done: the key is gone from the page
function closeNewKey() {
  document.getElementById("outsideKeyValue").value = "";
  document.getElementById("outsideNewKey").hidden = true;
  document.getElementById("outsideName").focus({ preventScroll: true });
}

// Revoke a key (after asking): the app with it stops reaching the account right away
async function revokeOutsideKey(key) {
  if (!window.confirm(`Revoke the key "${key.name}"? The app or agent using it stops reaching your account right away.`)) return;
  document.querySelectorAll("#outsideList button").forEach(button => { button.disabled = true; });
  const result = await budgetApi("/api/outside/revoke", { id: key.id });
  if (result.ok && result.data) {
    outsideKeys = result.data.keys;
    BudgetUI.showToast(`Key revoked: ${key.name}.`);
  } else {
    BudgetUI.showToast(accountError(result, "Couldn't revoke the key. Please try again."), true);
  }
  renderOutside();
}

//#endregion

// =====================================================================
// #region APPLE, GOOGLE, AND MICROSOFT (on standby; see signin.js in the API)
// =====================================================================
// Each provider the server has set up: Connect (its sign-in page, which sends the person back here connected, with
// #signin-linked=<provider>) or, once connected, Disconnect (only while the account keeps another way to sign in). An
// account made with one has no password until one is set (see renderPasswordless), and Confirm It's You signs in with
// the provider again (back here with #signin=<code> for a fresh session).
// It's on standby until each provider is set up (its secrets, and its official button and logo): this code and every
// line that uses it (marked "On standby") are commented out, and so is the card in settings.html.

/*
// What a provider sign-in that came back with a problem says here
const SETTINGS_SIGNIN_ERRORS = {
  cancelled: "Connecting was cancelled.",
  expired: "That took too long. Please try again.",
  failed: "That didn't go through. Please try again.",
  taken: "That account already signs in to another Prismal Planning account, so it can't be connected here too.",
  other: "That isn't the account connected here. Confirm with the one that's connected."
};

// The providers, connected or not
function renderSignIns() {
  const card = document.getElementById("signInWith");
  if (!signIns || (signIns.providers.length === 0 && signIns.connected.length === 0)) {
    card.hidden = true;
    return;
  }
  card.hidden = false;
  document.getElementById("signInWithStatus").textContent = signIns.hasPassword
    ? "Sign in with any of these too. Your password keeps working."
    : "Your account signs in with these (it doesn't have a password). Keep at least one connected, or set a password.";
  const list = document.getElementById("signInWithList");
  const rows = signIns.providers.map(provider => ({ provider, link: signIns.connected.find(item => item.provider === provider.id) || null }));
  // (One connected that the server doesn't offer anymore still shows, to take off)
  for (const link of signIns.connected) if (!rows.some(row => row.provider.id === link.provider)) rows.push({ provider: { id: link.provider, name: link.name }, link });
  list.replaceChildren(...rows.map(({ provider, link }) => {
    const item = BudgetUI.element("li", "passkeyItem");
    const about = BudgetUI.element("div", "passkeyAbout");
    about.append(BudgetUI.element("strong", "", provider.name), BudgetUI.element("span", "panelHint", link
      ? `Connected ${formatDay(link.since)}${link.email ? `, as ${link.email}` : ""}`
      : "Not connected"));
    item.append(about, link
      ? settingsButton("Disconnect", "danger", (event) => disconnectProvider(provider, event.currentTarget))
      : settingsButton("Connect", "primary", (event) => startProvider(provider, "link", event.currentTarget)));
    return item;
  }));
}

// Off to a provider's sign-in page: to connect it (intent "link"), or to confirm it's you ("confirm")
async function startProvider(provider, intent, button) {
  button.disabled = true;
  const result = await budgetApi("/api/oauth/start", { provider: provider.id, intent, browser: signInBrowser() });
  if (result.ok && result.data && result.data.url) {
    workspaceLoaded = false; // (Leaving for the provider's page: nothing more to save)
    window.location.assign(result.data.url);
    return;
  }
  button.disabled = false;
  BudgetUI.showToast(accountError(result, "Couldn't open it. Please try again."), true);
}

// Take a provider off the account
async function disconnectProvider(provider, button) {
  if (!window.confirm(`Disconnect ${provider.name}? It won't sign in to your account anymore.`)) return;
  button.disabled = true;
  const result = await budgetApi("/api/oauth/disconnect", { provider: provider.id });
  button.disabled = false;
  if (!result.ok || !result.data) {
    BudgetUI.showToast(accountError(result, "Couldn't disconnect it. Please try again."), true);
    return;
  }
  signIns = result.data;
  renderSignIns();
  renderPasswordless();
  BudgetUI.showToast(`${provider.name} is disconnected.`);
}

// Back from a provider: connected (#signin-linked=<provider>), confirmed (#signin=<code>, traded for a fresh session),
// or what went wrong (#signin-error=<reason>). The address loses it right away.
async function signInReturn() {
  const back = new URLSearchParams(location.hash.slice(1));
  if (!back.has("signin") && !back.has("signin-linked") && !back.has("signin-error")) return;
  history.replaceState(null, "", location.pathname + location.search);
  if (back.has("signin-error")) {
    BudgetUI.showToast(SETTINGS_SIGNIN_ERRORS[back.get("signin-error")] || SETTINGS_SIGNIN_ERRORS.failed, true);
    return;
  }
  if (back.has("signin-linked")) {
    const provider = signIns?.connected.find(item => item.provider === back.get("signin-linked"));
    BudgetUI.showToast(`${provider ? provider.name : "It"} is connected. You can sign in with it now.`);
    document.getElementById("signInWith").scrollIntoView({ block: "center" });
    return;
  }
  const result = await budgetApi("/api/oauth/finish", { code: back.get("signin"), browser: signInBrowser() });
  if (!result.ok || !result.data || !result.data.token) {
    BudgetUI.showToast(accountError(result, "That didn't go through. Please try again."), true);
    return;
  }
  localStorage.setItem("prismal_jwt", result.data.token);
  localStorage.setItem("prismal_last_activity", Date.now().toString());
  const fresh = await budgetApi("/api/account");
  if (fresh.ok && fresh.data) account = fresh.data;
  renderAccount();
  BudgetUI.showToast("Thanks, that's you. For the next 10 minutes, you can change your email, set a password, add a passkey, or delete your account.");
}
*/

//#endregion

// =====================================================================
// #region HELPERS
// =====================================================================

function settingsButton(label, kind, onClick) {
  const button = BudgetUI.element("button", `budgetButton ${kind}`.trim(), label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

// A link styled like a button (calendar apps open from these)
function settingsLink(label, href, newTab) {
  const link = BudgetUI.element("a", "budgetButton", label);
  link.href = href;
  if (newTab) {
    link.target = "_blank";
    link.rel = "noopener";
  }
  return link;
}

//#endregion

// This device's Kitchen switches show right away, like its other choices (down here, once what they use is declared),
// and the Kitchen tab's link to them goes to them
renderRecipesCard();
if (location.hash === "#recipesCard") window.showSpot(document.getElementById("recipesCard"));
