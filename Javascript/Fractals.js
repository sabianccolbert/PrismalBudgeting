// Fractals: the account's calendar. Calendar Fractals are its calendars (each a name and a color), and their entries show
// on Home's days with the budget's, in their fractal's color: a line each on a day that isn't zoomed, and on a zoomed day,
// blocks beside the hours (or the same lines, with its List switch on). This file keeps the calendar as the API sends it
// (the API's fractals.js), works out which entries land on which days (repeating ones too, the same way the API does for
// their alerts), draws them into a day, and has the calendar's windows: the fractal list, a fractal's name and color, and
// a calendar entry's form (New Entry's Calendar Entry, and a tapped entry's). Home (Calendar Page.js), the Budgets,
// Calendars & Spreadsheets page, Settings, and the Quick Calendar page use it.

window.Fractals = (() => {
  "use strict";

  // What this device keeps (Layout.js keeps them through a sign-out, like its other choices)
  const VIEW_KEY = "prismal_calendar_view";   // Whether Home's calendar shows the budget's lines and the Calendar Fractals'
                                              // entries: "budget", "both", "calendar", or "none" (Meals: checked or not)
  const OFF_KEY = "prismal_fractals_off";     // The fractals unchecked here: [id, ...] ("shared" for Shared With You)
  const LIST_KEY = "prismal_calendar_list";   // "1": an open day lists its calendar entries instead of drawing blocks
  const HOURS_KEY = "prismal_day_hours";     // "1": an open day shows all 24 hours, not only the ones its entries are in
  const ICONS_KEY = "prismal_quickcal_icons"; // The Quick Calendar icons this device made or used (the starts of their keys' hashes)
  const VIEWS = ["budget", "both", "calendar", "none"];

  const SHARED = "shared";          // The fractal an entry shared with the account shows under
  const SHARED_COLOR = "#8a8fa8";
  const COLORS = BudgetUI.CARD_COLORS;
  const MAX_TITLE = LIMITS.title;
  const MAX_NOTES = LIMITS.note;
  const MAX_ALERTS = LIMITS.alerts;
  const DAY_MINUTES = 1440;
  const HOUR_EM = 2.2;         // How tall an hour is beside an open day's times
  // A length that many hours down an open day's times, at the hour's height now (Classic Days.js squeezes its grid's
  // --hourScale while two fingers pinch the day, so all 24 hours fit)
  const hoursDown = (hours) => `calc(${+(hours * HOUR_EM).toFixed(4)}em * var(--hourScale, 1))`;
  const MIN_BLOCK_MINUTES = 30; // The shortest a block is drawn (so its title fits)
  const SHORT_BLOCK_MINUTES = 60; // A block shorter than this has a line for its title and no more (no time under it)
  const SIDE_BY_SIDE = 3;      // Blocks that overlap share the day's width up to this many across...
  const OVERLAP_EM = 0.9;      // ...and past it, a block over another in its lane sits this much to the right of it...
  const OVERLAP_MOST = 3;      // ...up to this many deep (more go over at the same place)
  const TRAVEL_CHOICES = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
  const REPEAT_UNITS = [{ value: "days", label: "Days" }, { value: "weeks", label: "Weeks" }, { value: "months", label: "Months" }];
  const ALERT_UNITS = [{ value: "minutes", label: "Minutes" }, { value: "days", label: "Days" }, { value: "weeks", label: "Weeks" }, { value: "months", label: "Months" }];

  const el = (tag, className = "", text = "") => BudgetUI.element(tag, className, text);
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch {} };
  const toast = (message, warning = false) => BudgetUI.showToast(message, warning);

  // =====================================================================
  // #region THE CALENDAR'S DATA
  // =====================================================================

  let data = null;    // { fractals, events, invitations, waiting, links, icons }, once it's in
  let loading = null; // That request, while it's on its way
  let dayCache = new Map();

  // How the calendar is read and saved. The Quick Calendar page swaps in its own (its key instead of a sign-in): with
  // Settings' Full Editing on (data.fullEdit, as it starts) its entries change as they do here, and with it off new
  // ones wait to be added and nothing else changes (quickOnlyShows). save's sharesFrom: a new entry is shared with the
  // people another of the account's entries is (a repeating entry's day changed by itself). A packed entry (more than a
  // month back, see OLDER ENTRIES) comes back into the list before it's saved or deleted (live); archive reads packed
  // ones, and restore brings one back.
  let store = {
    quick: false,
    load: () => call(`/api/fractals${iconsQuery()}`),
    // (back: Undo putting a repeating entry back, with the days that passed its change or delete saved: see putEntry)
    save: async (id, fractal, event, sharesFrom = null, back = null) => (await live(id)) || call("/api/fractals/event", { ...(id ? { id } : {}), fractal, event, ...(sharesFrom ? { sharesFrom } : {}), ...(back ? { back } : {}) }),
    // (takeBack: Undo taking back an entry's own creation, so the API keeps none of its days: none were anyone's past)
    remove: async (id, { takeBack = false } = {}) => (await live(id)) || call("/api/fractals/event/delete", { id, ...(takeBack ? { takeBack: true } : {}) }),
    archive: (from, to) => call(`/api/fractals/archive?from=${from}&to=${to}`),
    restore: (fractal, month, id) => call("/api/fractals/archive/restore", { fractal, month, id })
  };

  // One request (a POST of JSON with a body, a GET without): { ok, status, data }, never throwing (status 0: no answer).
  // The calendar's requests name the budget this page has open, whose Calendar Fractals show with the account's own.
  async function call(path, body) {
    const token = read("prismal_jwt");
    const address = path.startsWith("/api/fractals") && window.Budgets ? `${path}${path.includes("?") ? "&" : "?"}${window.Budgets.query()}` : path;
    try {
      const response = await fetch(`${window.API_BASE_URL}${address}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      let answer = null;
      try { answer = await response.json(); } catch {}
      if (response.status === 401 && !store.quick && typeof signedOutElsewhere === "function") signedOutElsewhere(token);
      // (Near the account's calendar reads for now, from a Quick Calendar icon's linked fractals: Limits.fromApi)
      if (answer && answer.limitNote) Limits.fromApi(answer.limitNote);
      return { ok: response.ok, status: response.status, data: answer };
    } catch {
      return { ok: false, status: 0, data: null };
    }
  }

  // On the Quick Calendar page with Settings' Full Editing off: the entries already on the calendar only show there
  const quickOnlyShows = () => store.quick && !(data && data.fullEdit);

  // What went wrong with a request, in words: its own when it has them (the API's, or a Quick Calendar icon's page
  // showing its copy, which never asks), then that the server couldn't be reached, then the fallback
  function problem(result, fallback) {
    if (result.data && result.data.error) return result.data.error;
    if (result.status === 0) return "Couldn't reach the server. Please check your connection and try again.";
    return fallback;
  }

  // A new copy of the calendar from the API (every route about it answers with one)
  function took(answer) {
    // (Shards come with a Quick Calendar icon's answers; one without them keeps the ones there)
    const shards = Array.isArray(answer.shards) ? answer.shards : data && Array.isArray(data.shards) ? data.shards : [];
    const before = data;
    data = {
      fractals: answer.fractals,
      events: Array.isArray(answer.events) ? answer.events : [],
      invitations: Array.isArray(answer.invitations) ? answer.invitations : [],
      // (Whole fractals shared with the account, for it to join)
      fractalInvitations: Array.isArray(answer.fractalInvitations) ? answer.fractalInvitations : [],
      waiting: Array.isArray(answer.waiting) ? answer.waiting : [],
      links: answer.links || { all: null, fractals: {} },
      icons: answer.icons || 0,
      // (How many entries are kept under the account, for Limits.near)
      kept: Number.isInteger(answer.kept) ? answer.kept : null,
      // (A Quick Calendar icon's answer: its budget's linked fractals, Holidays, and order, see budgetSheets)
      sheets: answer.sheets && typeof answer.sheets === "object" ? answer.sheets : null,
      // (The Quick Calendar page's shards, see SHARDS)
      shards,
      // (A Quick Calendar icon's answer: Settings' Full Editing is on, see quickOnlyShows)
      fullEdit: answer.fullEdit === true
    };
    // (Entries this read packed into their months, or another device's read since, or other fractals shown (another
    // budget): the packed months read before are out of date)
    const fractalIds = data.fractals.map(fractal => fractal.id).join();
    if (answer.packed || packedSince(before, data) || fractalIds !== archiveFractals) forgetArchive(fractalIds);
    dayCache = new Map();
    document.dispatchEvent(new CustomEvent("fractals:changed"));
  }

  // Were entries packed since the copy before (by another device's read)? A fractal's packed months changed (how many
  // entries they hold, or when they last changed), or an entry from before the days that can be packed left the list
  // (one brought back here and changed, then packed again elsewhere, would be missing from its day, and one changed
  // elsewhere would show as it was)
  function packedSince(before, now) {
    if (!before) return false;
    const counts = (copy) => copy.fractals.map(fractal => `${fractal.id}:${fractal.packed || 0}:${fractal.packedAt || 0}`).join();
    if (counts(before) !== counts(now)) return true;
    const edge = plusDays(formatToYMD(today), -ARCHIVE_EDGE_DAYS);
    const listed = new Set(now.events.map(event => event.id));
    return before.events.some(event => event.end < edge && !listed.has(event.id));
  }

  // The calendar, from the API (again, when fresh); resolves to it, or null when it couldn't load
  // (One that a change here overtook isn't used: it may be from before the change, whose own answer is the newer copy)
  let changesMade = 0;
  let lastLoaded = "";
  function load(fresh = false, onlyIfNew = false) {
    if (data && !fresh) return Promise.resolve(data);
    if (loading) return loading;
    const changesBefore = changesMade;
    loading = store.load().then((result) => {
      if (!result.ok || !result.data || !Array.isArray(result.data.fractals) || (data && changesMade !== changesBefore)) return data;
      const text = JSON.stringify(result.data);
      if (!data || !onlyIfNew || text !== lastLoaded) took(result.data);
      lastLoaded = text;
      return data;
    }).finally(() => { loading = null; });
    return loading;
  }

  // The calendar read again while its page stays open: nothing is drawn again unless something changed
  const look = () => load(true, true);

  // Is a calendar here, or one entry, shared with another account (from either side)?
  const withOthers = () => !!data && [...data.fractals, ...data.events].some(item => item.sharedBy || item.fractal === SHARED || (Array.isArray(item.people) && item.people.length > 0));

  // A change to the calendar: the answer is the calendar as it is now. Resolves to the request's result.
  async function change(route, body) {
    // (A packed entry comes back into the list before it's shared, or stops being shared: OLDER ENTRIES)
    if (route === "share" || route === "unshare") {
      const stopped = await live(body.event);
      if (stopped) return stopped;
    }
    const before = data ? counts(data) : null;
    changesMade++;
    const result = await call(`/api/fractals/${route}`, body);
    if (result.ok && result.data && Array.isArray(result.data.fractals)) {
      changesMade++;
      lastLoaded = "";
      took(result.data);
      if (before) nearLimits(before, counts(data));
    }
    return result;
  }

  // What the calendar has that has limits (LIMITS), counted: the entries kept under the account (the API's count), its
  // own fractals and its budget's, and who each of its own fractals and entries is shared with
  function counts(calendar) {
    const shared = (list) => Object.fromEntries(list.filter(item => Array.isArray(item.people)).map(item => [item.id, item.people.length]));
    return {
      events: Number.isInteger(calendar.kept) ? calendar.kept : null,
      own: calendar.fractals.filter(fractal => !fractal.perBudget && !fractal.sharedBy).length,
      budget: calendar.fractals.filter(fractal => fractal.perBudget).length,
      fractalPeople: shared(calendar.fractals),
      eventPeople: shared(calendar.events)
    };
  }

  // After a change, a toast for each that grew near its limit (Limits.near says so once a page for each)
  function nearLimits(before, after) {
    if (after.events !== null && before.events !== null && after.events > before.events) Limits.near("events", after.events);
    if (after.own > before.own) Limits.near("fractals", after.own);
    if (after.budget > before.budget) Limits.near("fractals", after.budget, "this budget");
    for (const kind of ["fractalPeople", "eventPeople"]) {
      for (const [id, count] of Object.entries(after[kind])) if (count > (before[kind][id] || 0)) Limits.near(kind, count);
    }
  }

  // This device's own Quick Calendar icons, for the API: what they queued joins the calendar as it loads here
  function ownIcons() {
    try {
      const list = JSON.parse(read(ICONS_KEY) || "[]");
      return Array.isArray(list) ? list.filter(id => /^[0-9a-f]{16}$/.test(id)) : [];
    } catch {
      return [];
    }
  }
  const iconsQuery = () => (ownIcons().length > 0 ? `?icons=${ownIcons().join(",")}` : "");

  // Keep an icon's id as this device's own (the start of its key's SHA-256, the way the API names it)
  async function rememberIcon(key) {
    if (!key || !window.crypto || !crypto.subtle) return;
    try {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(key)));
      const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 16);
      write(ICONS_KEY, JSON.stringify([id, ...ownIcons().filter(known => known !== id)].slice(0, 20)));
    } catch {}
  }

  //#endregion

  // =====================================================================
  // #region WHAT THIS DEVICE SHOWS
  // =====================================================================

  let shownKept = null; // (What shownSettings read, for the work at hand)

  // What this device keeps about what the calendar shows ({ view, off }), read once for the work at hand and again after
  // it (a microtask, so another tab's change is seen): every day and entry drawn asks
  function shownSettings() {
    if (!shownKept) {
      let off = [];
      try {
        const list = JSON.parse(read(OFF_KEY) || "[]");
        if (Array.isArray(list)) off = list.map(String);
      } catch {}
      shownKept = { view: read(VIEW_KEY), off };
      Promise.resolve().then(() => { shownKept = null; });
    }
    return shownKept;
  }

  // What Home's calendar shows, each checked on its own (kept on this device): { money: the budget's lines, calendar: the
  // Calendar Fractals' entries, meals: the budget's meals (Meals checked), drawn between the two }. The Quick Calendar
  // page has no budget lines.
  function shows() {
    const meals = !!window.Kitchen && isShown(MEALS_ID);
    if (store.quick) return { money: false, calendar: true, meals };
    const stored = shownSettings().view;
    const kept = VIEWS.includes(stored) ? stored : "both";
    return { money: kept === "budget" || kept === "both", calendar: kept === "both" || kept === "calendar", meals };
  }

  // The same as one word, for what only asks whether the budget's lines show and whether any of the calendar's do:
  // "budget" (only the budget's lines), "both", or "calendar" (no budget lines)
  function view() {
    if (store.quick) return "calendar";
    const { money, calendar, meals } = shows();
    return money ? (calendar || meals ? "both" : "budget") : "calendar";
  }

  // Show the budget's lines, the calendar's entries, both, or neither ("none"), and draw again
  function setView(mode) {
    write(VIEW_KEY, VIEWS.includes(mode) ? mode : "both");
    shownKept = null;
    dayCache = new Map();
    document.dispatchEvent(new CustomEvent("fractals:changed"));
  }

  // Check or uncheck one of the three: "money", "calendar", or "meals"
  function setShows(part, on) {
    if (part === "meals") return setShown(MEALS_ID, on);
    const next = { ...shows(), [part]: !!on };
    setView(next.money ? (next.calendar ? "both" : "budget") : (next.calendar ? "calendar" : "none"));
  }

  // The three checks, as buttons that each turn one on or off: $ (the budget), a calendar (Calendar Fractals), and the
  // Kitchen's mark (Meals, where the budget has a kitchen). className: "calendarView segmented" (Home's header) or "cellView" (a
  // zoomed day, Process Budget.js). Each shows what's checked as it changes (fractals:changed).
  function viewChecks(className) {
    const group = el("div", className);
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "What the calendar shows");
    const buttonClass = className === "cellView" ? "cellViewButton" : "budgetButton viewCheck";
    const icon = (name) => {
      const mark = el("span", `buttonIcon ${name}`);
      mark.setAttribute("aria-hidden", "true");
      return mark;
    };
    const parts = [
      ["money", "Budget entries", () => "$"],
      ["calendar", "Calendar entries", () => icon("iconCalendar")],
      ...(window.Kitchen ? [["meals", "Meals", () => icon("iconRecipes")]] : [])
    ];
    const buttons = parts.map(([part, label, face]) => {
      const button = el("button", buttonClass);
      button.type = "button";
      button.dataset.part = part;
      button.title = `Show ${label.toLowerCase()}`;
      button.setAttribute("aria-label", label);
      const tick = el("span", "viewTick");
      tick.setAttribute("aria-hidden", "true");
      button.append(tick, face());
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        setShows(part, !shows()[part]);
        // (A zoomed day draws again with new buttons: the one tapped keeps the focus)
        if (className === "cellView") requestAnimationFrame(() => document.querySelector(`td.is-editing .cellViewButton[data-part="${part}"]`)?.focus({ preventScroll: true }));
      });
      group.appendChild(button);
      return button;
    });
    const refresh = () => {
      const now = shows();
      for (const button of buttons) button.setAttribute("aria-pressed", String(!!now[button.dataset.part]));
    };
    refresh();
    // (Home's header is drawn once and follows each change; a zoomed day's three are drawn again with the day)
    if (className !== "cellView") document.addEventListener("fractals:changed", refresh);
    return group;
  }

  // The fractals unchecked on this device
  function hidden() {
    return [...shownSettings().off];
  }

  const isShown = (fractalId) => !shownSettings().off.includes(String(fractalId));

  // Check or uncheck a fractal on this device (its entries show while it's checked)
  function setShown(fractalId, on) {
    const rest = hidden().filter(id => id !== String(fractalId));
    write(OFF_KEY, JSON.stringify(on ? rest : [...rest, String(fractalId)]));
    shownKept = null;
    dayCache = new Map();
    document.dispatchEvent(new CustomEvent("fractals:changed"));
  }

  // Check or uncheck every fractal in a list at once (the list's All box)
  function setAllShown(fractalIds, on) {
    const listed = new Set(fractalIds.map(String));
    const rest = hidden().filter(id => !listed.has(id));
    write(OFF_KEY, JSON.stringify(on ? rest : [...rest, ...listed]));
    shownKept = null;
    dayCache = new Map();
    document.dispatchEvent(new CustomEvent("fractals:changed"));
  }

  // Does a zoomed day list its calendar entries (instead of drawing them beside the hours)?
  const listMode = () => read(LIST_KEY) === "1";
  const allHours = () => CLASSIC_STYLE || read(HOURS_KEY) === "1"; // (A Classic day always shows them all)

  // A fractal by its id: the account's or the budget's, a linked one, Holidays, or Meals (null for none)
  function fractalById(fractalId) {
    return (data && data.fractals.find(item => item.id === fractalId)) || (String(fractalId).startsWith("linked:") ? linkedFractal(fractalId) : null)
      || (fractalId === HOLIDAYS_ID ? holidayFractals()[0] || null : null) || (fractalId === MEALS_ID ? mealFractals()[0] || null : null);
  }

  // A fractal's color (Shared With You's is grey; a linked fractal's is its own)
  function colorOf(fractalId) {
    if (fractalId === SHARED) return SHARED_COLOR;
    const fractal = fractalById(fractalId);
    return fractal ? fractal.color : SHARED_COLOR;
  }

  // A fractal's name (Shared With You for entries shared with the account)
  function nameOf(fractalId) {
    if (fractalId === SHARED) return "Shared With You";
    const fractal = fractalById(fractalId);
    return fractal ? fractal.name : "";
  }

  // Black or white, whichever reads better on a color (by its contrast with each)
  function textOn(hex) {
    const channel = (index) => {
      const value = parseInt(hex.slice(1 + 2 * index, 3 + 2 * index), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    const luminance = 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
    return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05) ? "#000000" : "#ffffff";
  }

  //#endregion

  // =====================================================================
  // #region WHEN AN ENTRY HAPPENS (the API's fractals.js works these out the same way)
  // =====================================================================

  const dayOf = (ymd) => createSafeMidnight(ymd, true);
  const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  // (Worked out in Dates.js, which meals share: occurrences, and a repeating entry's day of its own, ownView)
  const { occurrences, ownView, plusDays, daysBetween } = Repeats;

  // The part of an occurrence that's on one day: { event, day, last, whole (all of that day), start, end (minutes) }, or
  // null when none of it is (one that ends at midnight isn't on the day after)
  function partOn(occurrence, ymd) {
    const { event, day, last } = occurrence;
    // (A day deleted or moved by itself leaves its mark on its own day, as a line)
    if (occurrence.gone) return ymd === day ? { ...occurrence, on: ymd, whole: true, start: 0, end: DAY_MINUTES } : null;
    if (event.allDay) return { ...occurrence, on: ymd, whole: true, start: 0, end: DAY_MINUTES };
    const start = ymd === day ? minutesOf(event.startTime) : 0;
    const end = ymd === last ? minutesOf(event.endTime) : DAY_MINUTES;
    if (end <= start && ymd !== day) return null;
    return { ...occurrence, on: ymd, whole: start === 0 && end === DAY_MINUTES, start, end: Math.max(end, start) };
  }

  // An entry's occurrences from one day through another, as this device shows them. One with times kept in another time
  // zone (made in one, and this device is in another: Dates.js Zones) is shown at this device's time, each occurrence on
  // its own (so a change of clocks in either zone moves it as it should), on the days that come to here: [{ event (a copy
  // with this device's times, shownFrom, its own zone, and zoneDay), day, last, zoneDay (its day in its own zone, which
  // taps and changes go by) }]. A repeating one's day of its own goes by that day's own title and times, and a deleted or
  // moved day's mark is on the day it would have been here. Any other is as occurrences gives it.
  const isTimed = (entry) => !entry.allDay && !!entry.startTime;
  function shownOccurrences(event, from, to, marks = false) {
    const own = event.repeat && event.own ? event.own : null;
    if ((!isTimed(event) && !own) || !Zones.differs(event.zone)) return occurrences(event, from, to, { marks });
    const here = (ymd, time) => Zones.toDevice(ymd, minutesOf(time), event.zone);
    const shown = [];
    for (const occurrence of occurrences(event, plusDays(from, -1), plusDays(to, 1), { marks })) {
      if (occurrence.gone) {
        const kept = own[occurrence.day];
        const day = isTimed(event) ? here(occurrence.day, event.startTime).ymd : occurrence.day;
        const gone = kept.start && isTimed(kept) ? here(kept.start, kept.startTime).ymd : occurrence.gone;
        // (One that moved only in its own zone's days is still on the same day here)
        if (day >= from && day <= to && gone !== day) shown.push({ ...occurrence, day, last: day, gone, zoneDay: occurrence.day });
        continue;
      }
      const one = occurrence.event;
      if (!isTimed(one)) {
        if (occurrence.last >= from && occurrence.day <= to) shown.push(occurrence);
        continue;
      }
      const start = here(occurrence.day, one.startTime);
      const end = here(occurrence.last, one.endTime);
      if (end.ymd < from || start.ymd > to) continue;
      const zoneDay = occurrence.day;
      shown.push({ event: { ...one, startTime: clock(start.minutes), endTime: clock(end.minutes), shownFrom: event.zone, zoneDay }, day: start.ymd, last: end.ymd, zoneDay, ...(occurrence.changed ? { changed: true } : {}) });
    }
    return shown;
  }

  // A page left open while its device moves to another time zone (a trip): when it comes back into view there, its
  // calendar's times are worked out again for the new one, and it says so (the budget's own days follow the device's
  // date: Process Budget.js deviceDayChanged)
  let zoneShown = Zones.device();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Zones.device() === zoneShown) return;
    zoneShown = Zones.device();
    dayCache = new Map();
    document.dispatchEvent(new CustomEvent("fractals:changed"));
    if (data && data.events.some(event => !event.allDay && Zones.differs(event.zone))) toast(`You're in ${Zones.place(zoneShown)} time now, so your calendar shows its entries at the times they are here.`);
  });

  // Work out the entries on each day from one through another, once (a window of the calendar)
  function prepare(from, to) {
    if (!data) return;
    const days = new Map();
    for (let day = from; day <= to; day = plusDays(day, 1)) days.set(day, []);
    const off = hidden();
    // (Meals' entries while Meals is checked, and the others' while Calendar Fractals are: see shows)
    const { calendar, meals } = shows();
    const wanted = (fractalId) => !off.includes(String(fractalId)) && (String(fractalId) === MEALS_ID ? meals : calendar);
    // (A linked fractal's entries, and Holidays', are worked out for just these days: see LINKED FRACTALS and HOLIDAYS)
    const linked = otherFractals().filter(fractal => wanted(fractal.id)).flatMap(fractal => otherEventsIn(fractal, from, to));
    for (const event of [...(calendar ? data.events : []), ...(calendar ? archivedIn(from, to) : []), ...linked]) {
      if (!wanted(event.fractal)) continue;
      for (const occurrence of shownOccurrences(event, from, to, true)) {
        for (let day = occurrence.day < from ? from : occurrence.day; day <= occurrence.last && day <= to; day = plusDays(day, 1)) {
          const part = partOn(occurrence, day);
          if (part) days.get(day).push(part);
        }
      }
    }
    for (const [day, parts] of days) {
      // (Meals first: under the budget's lines, over the calendar's entries)
      parts.sort((a, b) => (isMeal(b) - isMeal(a)) || (b.whole - a.whole) || (a.start - b.start) || (b.end - a.end) || a.event.title.localeCompare(b.event.title));
      dayCache.set(day, parts);
    }
  }

  // Is a day's part one of the meals?
  const isMeal = (part) => String(part.event.fractal) === MEALS_ID;

  // Every entry that happens from one day through another (YYYY-MM-DD), checked here or not, linked fractals' and
  // Holidays' too, and packed ones once their months are in (they're read now: OLDER ENTRIES): [{ event, day, last }]
  // (Home's Search)
  function occurrencesBetween(from, to) {
    if (!data) return [];
    const linked = otherFractals().flatMap(fractal => otherEventsIn(fractal, from, to));
    return [...data.events, ...archivedIn(from, to), ...linked].flatMap(event => shownOccurrences(event, from, to));
  }

  // Each fractal's hours from one day through another (YYYY-MM-DD), checked or not, linked fractals' too: the time its
  // entries with a time take on those days (an entry past midnight counts each day's part; all-day ones don't count).
  // Map: a fractal's id (as text) -> hours
  function hoursBetween(from, to) {
    const minutes = new Map();
    for (const occurrence of occurrencesBetween(from, to)) {
      for (let day = occurrence.day < from ? from : occurrence.day; day <= occurrence.last && day <= to; day = plusDays(day, 1)) {
        const part = partOn(occurrence, day);
        if (!part || part.whole) continue;
        const id = String(part.event.fractal);
        minutes.set(id, (minutes.get(id) || 0) + Math.max(0, part.end - part.start));
      }
    }
    return new Map([...minutes].map(([id, total]) => [id, Math.round((total / 60) * 100) / 100]));
  }

  // The calendar entries on a day (a Date), in order: the ones all day, then by when they start
  function eventsOn(date) {
    if (!data) return [];
    const ymd = formatToYMD(date);
    if (!dayCache.has(ymd)) prepare(ymd, ymd);
    return dayCache.get(ymd) || [];
  }

  //#endregion

  // =====================================================================
  // #region OLDER ENTRIES (packed by the API, a month at a time)
  // =====================================================================
  // The API packs an entry that ended more than a month back into its fractal's month (its fractals.js archiveDue: not
  // one that repeats, is shared with anyone, or changed in the last day), so a calendar kept for years stays small, and
  // those aren't in the list. Their months are read when the calendar shows days that far back (Home, the Quick Calendar
  // page, Search, a fractal's hours), LIMITS.archiveReadMonths at a time, and kept for the page: archived, by id, each an
  // entry like the list's with archived: { fractal, month } (where it's packed). The list's own copy of one wins. One
  // changed, deleted, or shared is brought back into the list first (live).

  const ARCHIVE_EDGE_DAYS = 27;          // Days back before which entries can be packed (a month is 28 days or more, less a
                                         // day for time zones)
  const ARCHIVE_RETRY_MS = 60 * 1000;    // A month that couldn't be read is tried again after this
  let archived = new Map();
  let archiveMonths = new Map();         // "YYYY-MM" -> "reading", "read", or when a read of it failed
  let archiveFractals = null;            // The fractals they were read for (their ids, joined)
  let archiveGeneration = 0;             // Goes up when they're forgotten, so a read on its way then is let go
  let archiveReads = Promise.resolve();  // The reads, one after another

  // Forget the packed months read (a read of the list packed more, or other fractals show now)
  function forgetArchive(fractals) {
    archived = new Map();
    archiveMonths = new Map();
    archiveFractals = fractals;
    archiveGeneration++;
  }

  // The months from one through another ("YYYY-MM"), and a month's first and last days
  function monthsFrom(first, last) {
    const months = [];
    let [year, month] = first.split("-").map(Number);
    const [lastYear, lastMonth] = last.split("-").map(Number);
    while (year < lastYear || (year === lastYear && month <= lastMonth)) {
      months.push(`${year}-${String(month).padStart(2, "0")}`);
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
    return months;
  }
  const monthFirst = (month) => `${month}-01`;
  const monthLast = (month) => `${month}-${String(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()).padStart(2, "0")}`;

  // The packed entries this page read that are on any of the days from one through another (YYYY-MM-DD). Months it hasn't
  // read are read now, and the calendar draws again once they're in (fractals:changed).
  function archivedIn(from, to) {
    if (!data || !store.archive) return [];
    const edge = plusDays(formatToYMD(today), -ARCHIVE_EDGE_DAYS);
    if (from >= edge) return [];
    const now = Date.now();
    const wanted = monthsFrom(from.slice(0, 7), (to < edge ? to : edge).slice(0, 7)).filter((month) => {
      const state = archiveMonths.get(month);
      return state === undefined || (typeof state === "number" && now - state > ARCHIVE_RETRY_MS);
    });
    if (wanted.length > 0) readArchive(wanted);
    if (archived.size === 0) return [];
    // (A day's room on each side, for one shown in another time zone)
    const first = plusDays(from, -1);
    const last = plusDays(to, 1);
    const listed = new Set(data.events.map(event => event.id));
    const fractals = new Set(data.fractals.map(fractal => fractal.id));
    return [...archived.values()].filter(event => !listed.has(event.id) && fractals.has(event.fractal) && event.start <= last && event.end >= first);
  }

  // Read packed months: the ones next to each other together, LIMITS.archiveReadMonths at a time, one read after another
  function readArchive(months) {
    for (const month of months) archiveMonths.set(month, "reading");
    const runs = [];
    for (const month of months) {
      const run = runs[runs.length - 1];
      if (run && run.length < LIMITS.archiveReadMonths && monthsFrom(run[run.length - 1], month).length === 2) run.push(month);
      else runs.push([month]);
    }
    const generation = archiveGeneration;
    archiveReads = archiveReads.then(async () => {
      let changed = false;
      for (const run of runs) {
        if (generation !== archiveGeneration) return;
        const result = await store.archive(monthFirst(run[0]), monthLast(run[run.length - 1]));
        if (generation !== archiveGeneration) return;
        if (!result.ok || !result.data || !Array.isArray(result.data.months)) {
          for (const month of run) archiveMonths.set(month, Date.now());
          continue;
        }
        // (Drawn again only when a read brought entries: months with none packed change nothing)
        for (const month of result.data.months) {
          for (const entry of Array.isArray(month.entries) ? month.entries : []) {
            archived.set(entry.id, packedEntry(entry, month));
            changed = true;
          }
        }
        for (const month of run) archiveMonths.set(month, "read");
      }
      if (changed) {
        dayCache = new Map();
        document.dispatchEvent(new CustomEvent("fractals:changed"));
      }
    }).catch(() => {});
  }

  // A packed entry as the list has one: it's this account's to change when its fractal is, and a fractal shared with it
  // names its owner (a packed entry is never shared by itself)
  function packedEntry(entry, month) {
    const fractal = data && data.fractals.find(item => item.id === month.fractal);
    return {
      ...entry, fractal: month.fractal, owned: !!fractal && fractal.canChange !== false, people: [],
      ...(fractal && fractal.sharedBy ? { owner: fractal.sharedBy } : {}), archived: { fractal: month.fractal, month: month.month }
    };
  }

  // Bring a packed entry back into the list before it's changed, deleted, or shared (the API changes only the list's).
  // Resolves to null when it's there (or never was packed), or to the request's result when it couldn't come back.
  async function live(id) {
    const entry = id ? archived.get(id) : null;
    if (!entry || !store.restore || (data && data.events.some(event => event.id === id))) return null;
    const result = await store.restore(entry.archived.fractal, entry.archived.month, id);
    if (!result.ok || !result.data || !Array.isArray(result.data.fractals)) return result;
    archived.delete(id);
    took(result.data);
    return result.data.error ? result : null;
  }

  // How many entries a fractal has: the list's, and its packed ones (the API counts them)
  const entriesIn = (fractal) => (data ? data.events.filter(event => event.fractal === fractal.id).length : 0) + (fractal.packed || 0);

  //#endregion

  // =====================================================================
  // #region TIMES AS PEOPLE READ THEM
  // =====================================================================

  // Are times shown as 1:00 PM (not 13:00)? Settings' Time Format on this device, or the device's own (Dates.js)
  const twelveHour = () => twelveHourClock();

  // A time of day: "9:30 AM" or "09:30" (short: "9:30a", for a day's small lines)
  function timeText(minutes, short = false) {
    const hour = Math.floor(minutes / 60) % 24;
    const minute = minutes % 60;
    if (!twelveHour()) return minutes === DAY_MINUTES ? "24:00" : `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    const shown = `${((hour + 11) % 12) + 1}${minute || !short ? `:${String(minute).padStart(2, "0")}` : ""}`;
    return short ? `${shown}${hour < 12 ? "a" : "p"}` : `${shown} ${hour < 12 ? "AM" : "PM"}`;
  }

  // When a day's part of an entry is, in a few words: "All day", "9:30a", or "until 5p" (the last day of a long one)
  function partWords(part, short = true) {
    if (part.whole) return "All day";
    if (part.on !== part.day) return `until ${timeText(part.end, short)}`;
    return short ? timeText(part.start, true) : `${timeText(part.start)} to ${part.on === part.last ? timeText(part.end) : "midnight"}`;
  }

  // An entry's days and times in full, for its window: "Thu 11/12/2026, 12:00 PM to 1:00 PM"
  function whenWords(event, day = event.start) {
    const last = plusDays(day, daysBetween(event.start, event.end));
    const first = showWeekdayDate(dayOf(day));
    if (event.allDay) return day === last ? `${first}, all day` : `${first} to ${showWeekdayDate(dayOf(last))}`;
    const start = timeText(minutesOf(event.startTime));
    const end = timeText(minutesOf(event.endTime));
    return day === last ? `${first}, ${start} to ${end}` : `${first}, ${start} to ${showWeekdayDate(dayOf(last))}, ${end}`;
  }

  // An entry's times when they're kept in another time zone than this device's, as they come to here: "Its times are New
  // York time (EST). Here, that's 8:00 AM to 9:00 AM on Thu 11/12/2026." ("" for any other: its zone is only shown then)
  function zoneWords(event, day = event.start) {
    if (event.allDay || !event.startTime || !Zones.differs(event.zone)) return "";
    const last = plusDays(day, daysBetween(event.start, event.end));
    const start = Zones.toDevice(day, minutesOf(event.startTime), event.zone);
    const end = Zones.toDevice(last, minutesOf(event.endTime), event.zone);
    const when = start.ymd === end.ymd
      ? `${timeText(start.minutes)} to ${timeText(end.minutes)} on ${showWeekdayDate(dayOf(start.ymd))}`
      : `${showWeekdayDate(dayOf(start.ymd))}, ${timeText(start.minutes)} to ${showWeekdayDate(dayOf(end.ymd))}, ${timeText(end.minutes)}`;
    return `Its times are ${Zones.place(event.zone)} time (${Zones.shortName(event.zone, Zones.instant(day, minutesOf(event.startTime), event.zone))}). Here, that's ${when}.`;
  }

  // "Every 2 weeks until 12/31/2026"
  function repeatWords(event) {
    if (!event.repeat) return "";
    const unit = event.repeat.count === 1 ? event.repeat.unit.slice(0, -1) : `${event.repeat.count} ${event.repeat.unit}`;
    return `Every ${unit}${event.until ? ` until ${showDate(dayOf(event.until))}` : ""}`;
  }

  //#endregion

  // =====================================================================
  // #region A DAY'S CALENDAR ENTRIES
  // =====================================================================

  // What every drawn entry carries, so a tap knows which one it is and which day's
  function mark(node, part) {
    node.classList.add("fractalEvent");
    node.dataset.event = part.event.id;
    // (One from another time zone is opened and changed by its day there; a repeating one's day changed by itself, by the
    // day it would have landed too)
    node.dataset.day = part.zoneDay || part.day;
    if (part.event.ownDay) node.dataset.own = part.event.ownDay;
    // (One a Quick Calendar icon added that hasn't joined the calendar yet has a dashed edge)
    node.classList.toggle("isWaiting", !!part.event.waiting);
    colorIn(node, part);
  }

  // Its fractal's color, and black or white words to read on it, for its style's sheet to draw it in
  function colorIn(node, part) {
    const color = colorOf(part.event.fractal);
    node.style.setProperty("--eventColor", color);
    node.style.setProperty("--eventWords", textOn(color));
  }

  // An entry as a line: its calendar mark, when it is, and its title, in its fractal's color
  function eventLine(part) {
    if (part.gone) return goneLine(part);
    if (isMeal(part)) return mealLine(part);
    const line = BudgetUI.noTranslate(el("div", "lineEvent fractalPart"));
    mark(line, part);
    line.append(window.Icons.mark("event", "eventSprite"), el("span", "eventTime", partWords(part)), " ", ...changedWords(part), part.event.title);
    line.setAttribute("aria-label", `${part.event.title}, ${partWords(part, false)}${part.changed ? ", changed by itself" : ""}`);
    return line;
  }

  // The foods a meal's day runs short of (their names), and whether it does
  const shortOf = (part) => (window.Kitchen ? window.Kitchen.mealShortOf(part.event.meal, part.on || part.day) : []);
  const isShortMeal = (part) => isMeal(part) && shortOf(part).length > 0;

  // A meal as a line, drawn like the budget's entries (its mark, a bowl, is empty when the Pantry is short for it), before
  // the calendar's entries. On an open day, it says what's short.
  function mealLine(part) {
    const line = BudgetUI.noTranslate(el("div", "lineEvent lineMeal fractalPart"));
    mark(line, part);
    const short = part.gone ? [] : shortOf(part);
    line.append(window.Icons.mark(short.length ? "short" : "meal", "mealMark"), ...changedWords(part), part.event.title);
    if (short.length) line.dataset.about = `The Pantry is short: ${short.join(", ")}`;
    line.setAttribute("aria-label", `${part.event.title}, a meal${part.changed ? ", changed by itself" : ""}${short.length ? `. The Pantry is short: ${short.join(", ")}` : ""}`);
    return line;
  }

  // The Pantry's foods that expire on a day, as a line of its own that goes to the Pantry (null for none, or when Settings'
  // switch for them is off): only where a day has room for its reasons (open, zoomed in, or in List Mode)
  function expiresLine(date) {
    const needs = window.Kitchen ? window.Kitchen.dayNeeds(date) : null;
    if (!needs || needs.expires.length === 0) return null;
    const line = el("a", "expiresLine fractalPart", "Expires in the Pantry: ");
    line.href = "/menu/recipes.html#pantryCard";
    line.append(BudgetUI.noTranslate(el("span", "", needs.expires.join(", "))));
    return line;
  }

  // A repeating entry's day changed by itself, still on its own day: "Changed •" before its title (it doesn't follow
  // changes to the entry anymore), or nothing for any other
  function changedWords(part) {
    return part.changed ? [el("span", "eventGone", "Changed"), " • "] : [];
  }

  // Can a repeating entry's day be changed by itself here? Not one that's shared with the account, linked, or a holiday, nor on
  // the Quick Calendar page with Full Editing off, nor a meal there (it's changed on Home).
  function changesDays(event) {
    if (!event.repeat || !event.owned || event.linked || event.holiday || event.waiting || quickOnlyShows()) return false;
    return !event.meal || !store.quick;
  }

  // What a repeating entry's day negated or moved by itself carries, so a tap opens it (openGoneDay): the day it would have
  // landed. One that can't be changed here only shows.
  function markGone(node, part) {
    if (!changesDays(part.event)) return false;
    node.dataset.event = part.event.id;
    node.dataset.day = part.zoneDay || part.day;
    node.dataset.gone = "1";
    return true;
  }

  // A repeating entry's day negated or moved by itself, on the day it would have landed: "Negated • Title", or the day it's
  // on now, "Moved 12/05 • Title", dimmed.
  function goneLine(part) {
    const line = BudgetUI.noTranslate(el("div", "lineEvent fractalPart isGone"));
    colorIn(line, part);
    if (markGone(line, part)) line.classList.add("fractalEvent");
    line.append(el("span", "eventGone", part.gone === "deleted" ? "Negated" : `Moved ${showDay(dayOf(part.gone))}`), ` • ${part.event.title}`);
    line.setAttribute("aria-label", part.gone === "deleted" ? `${part.event.title}, negated on this day` : `${part.event.title}, moved to ${showWeekdayDate(dayOf(part.gone))}`);
    return line;
  }

  // The entries with a time, laid out beside the hours, with each one's travel time counted as part of it. Entries that
  // overlap (one starting before another ends, through a chain of them) are a group. A group that needs SIDE_BY_SIDE
  // columns or fewer goes side by side: each block in its group's first column that's free when it starts, every column as
  // wide as the others, so no block covers another. A group that would need more has SIDE_BY_SIDE lanes instead: each
  // block goes in a lane that's free when it starts, or else the one with the fewest blocks still going, over them and a
  // little to the right (depth), so the left edge and title of each one under it still show. Either way, a block also
  // takes the columns to its right that nothing else is in while it's there (span), so it's only as narrow as it has to be.
  // { blocks: [{ part, column, columns (its group's, at most SIDE_BY_SIDE), span, depth, from (with its travel time), start,
  // end }] }
  function layOut(parts) {
    const blocks = parts.map(part => ({
      part,
      from: Math.max(0, part.start - (part.on === part.day ? part.event.travel || 0 : 0)),
      start: part.start,
      end: Math.min(DAY_MINUTES, Math.max(part.end, part.start + MIN_BLOCK_MINUTES))
    })).sort((a, b) => a.from - b.from || b.end - a.end);
    let group = [];
    let ends = [];
    let groupEnd = -1;
    const close = () => {
      if (ends.length <= SIDE_BY_SIDE) {
        for (const block of group) {
          block.columns = ends.length;
          block.depth = 0;
        }
      } else {
        const lanes = Array.from({ length: SIDE_BY_SIDE }, () => []);
        for (const block of group) {
          let lane = 0;
          let going = Infinity;
          lanes.forEach((blocksIn, at) => {
            const still = blocksIn.filter(other => other.end > block.from).length;
            if (still < going) {
              lane = at;
              going = still;
            }
          });
          block.column = lane;
          block.columns = SIDE_BY_SIDE;
          block.depth = going;
          lanes[lane].push(block);
        }
      }
      for (const block of group) {
        block.span = 1;
        for (let column = block.column + 1; column < block.columns; column++) {
          if (group.some(other => other !== block && other.column === column && other.from < block.end && block.from < other.end)) break;
          block.span++;
        }
      }
      group = [];
      ends = [];
    };
    for (const block of blocks) {
      if (block.from >= groupEnd && group.length > 0) close();
      let column = ends.findIndex(taken => taken <= block.from);
      if (column === -1) column = ends.length;
      ends[column] = block.end;
      block.column = column;
      group.push(block);
      groupEnd = Math.max(group.length === 1 ? 0 : groupEnd, block.end);
    }
    if (group.length > 0) close();
    return { blocks };
  }

  // The time now, in minutes since midnight, when DATE is today on this device (or null): where the now-line goes. It's
  // the time the day was drawn (each change to the page draws it again, and so does a refresh).
  function nowOn(date) {
    const now = new Date();
    if (formatToYMD(now) !== formatToYMD(date)) return null;
    return now.getHours() * 60 + now.getMinutes();
  }

  // The now-line: a line across the day at the time now, with the time at its left
  function nowLine(minutes) {
    const line = el("div", "nowLine fractalPart");
    line.setAttribute("role", "note");
    line.setAttribute("aria-label", `Now, ${timeText(minutes)}`);
    line.append(el("span", "nowTime", timeText(minutes, true)));
    return line;
  }

  // An open day's times: the hours down the left (an hour before its first entry to an hour after its last, or midnight to
  // midnight with All 24 Hours on), and a block for each entry with a time, in its fractal's color, its travel time dimmer
  // above it (over anything under it).
  // Blocks share the width up to SIDE_BY_SIDE across, and past that go over one another (see layOut); a title that doesn't
  // fit shows more of itself once the day has its size (fitTitles). On today, a line across it at the time now. It's as tall
  // as its hours, so the page scrolls, never the day.
  function timesBlock(parts, date) {
    const { blocks } = layOut(parts);
    const all = allHours();
    const first = all ? 0 : Math.max(0, Math.floor(Math.min(...blocks.map(block => block.from)) / 60) - 1);
    const last = all ? 24 : Math.min(24, Math.ceil(Math.max(...blocks.map(block => block.end)) / 60) + 1);
    const scroller = el("div", "dayTimesScroll");
    const grid = el("div", "dayTimesGrid");
    // (The grid is the whole day, moved up so its first hour showing is at the top)
    scroller.style.height = hoursDown(last - first);
    grid.style.height = hoursDown(24);
    grid.style.marginTop = hoursDown(-first);
    const hours = el("div", "dayHours");
    for (let hour = 0; hour <= 24; hour++) {
      const label = el("span", "dayHour");
      label.append(el("span", "", twelveHour() ? `${((hour + 11) % 12) + 1} ${hour % 24 < 12 ? "AM" : "PM"}` : `${String(hour).padStart(2, "0")}:00`));
      label.style.top = hoursDown(hour);
      hours.append(label);
    }
    const area = el("div", "dayBlocks");
    for (const block of blocks) {
      // (Its columns' place and width, a share of the day, moved right by how deep it is over others in its lane)
      const inset = Math.min(block.depth, OVERLAP_MOST) * OVERLAP_EM;
      const share = `${(block.column / block.columns) * 100}%`;
      const wide = `${(block.span / block.columns) * 100}%`;
      const left = inset ? `calc(${share} + ${inset}em)` : share;
      const width = inset ? `calc(${wide} - ${inset}em)` : wide;
      if (block.from < block.start) {
        const travel = el("div", "timeTravel");
        travel.style.top = hoursDown(block.from / 60);
        travel.style.height = hoursDown((block.start - block.from) / 60);
        travel.style.left = left;
        travel.style.width = width;
        colorIn(travel, block.part);
        if (!CLASSIC_STYLE) travel.append(el("span", "", `${block.start - block.from} min to get there`));
        travel.setAttribute("aria-hidden", "true");
        area.append(travel);
      }
      const node = BudgetUI.noTranslate(el("div", "timeBlock"));
      mark(node, block.part);
      node.style.top = hoursDown(block.start / 60);
      node.style.height = hoursDown((block.end - block.start) / 60);
      node.style.left = node.dataset.left = left;
      node.style.width = node.dataset.width = width;
      if (block.depth > 0) {
        node.classList.add("isOver");
        node.style.zIndex = node.dataset.z = String(1 + block.depth);
      }
      node.setAttribute("role", "button");
      node.tabIndex = 0;
      node.setAttribute("aria-label", `${block.part.event.title}, ${partWords(block.part, false)}${block.part.changed ? ", changed by itself" : ""}`);
      const blockTitle = el("span", "timeBlockTitle");
      blockTitle.append(...changedWords(block.part), block.part.event.title);
      node.append(blockTitle);
      if (block.end - block.start >= SHORT_BLOCK_MINUTES) node.append(el("span", "timeBlockTime", partWords(block.part, false)));
      else node.dataset.short = "1";
      area.append(node);
    }
    const now = nowOn(date);
    if (now !== null && now >= first * 60 && now <= last * 60) {
      const line = nowLine(now);
      line.classList.remove("fractalPart");
      line.style.top = hoursDown(now / 60);
      area.append(line);
    }
    grid.append(hours, area);
    scroller.append(grid);
    watchTitles(area);
    return scroller;
  }

  // A zoomed day's blocks get their titles fitted (fitTitles) once the day has its size, and again whenever that changes
  // (a phone's zoomed day is laid out at the screen's size after it's drawn, and its text can change size). Days that left
  // the page are let go.
  const TITLE_AREAS = new Set();
  const titleSizes = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
    for (const entry of entries) {
      if (entry.target.isConnected) fitTitles(entry.target);
      else letGoOfTitles(entry.target);
    }
  }) : null;

  // Stop watching a day's blocks once they've left the page
  function letGoOfTitles(area) {
    titleSizes?.unobserve(area);
    TITLE_AREAS.delete(area);
  }

  // A zoomed day's blocks, watched for their size (or, without a ResizeObserver, fitted on the next frame)
  function watchTitles(area) {
    for (const old of TITLE_AREAS) if (!old.isConnected) letGoOfTitles(old);
    TITLE_AREAS.add(area);
    if (titleSizes) titleSizes.observe(area);
    else requestAnimationFrame(() => fitTitles(area));
  }

  // A block whose title doesn't fit shows more of it. A short one (a line for its title and no more) reaches over the
  // columns beside it, to the right and then, for what's left, to the left, as far as its title needs, unless something
  // there has to stay in sight: another block's title (one starting while it's there), a title that runs down its block,
  // or another short block's reach. A taller one turns its title sideways, down the block, when the block is taller than
  // it is wide, or else lets it wrap onto the lines the block has. Past that, its title ends in "..." as always. Each block
  // starts again from where layOut put it. Not while a pinch squeezes a Classic day's hours (--hourScale, Classic Days.js's
  // PINCHING THE ZOOMED DAY), which changes their size on every frame: they're fitted again once they're back to it.
  function fitTitles(area) {
    const areaWidth = area.clientWidth;
    if (!areaWidth || area.parentElement?.style.getPropertyValue("--hourScale")) return;
    const nodes = [...area.querySelectorAll(".timeBlock")];
    for (const node of nodes) {
      node.classList.remove("isReaching", "isUpright", "isWrapped");
      node.style.left = node.dataset.left;
      node.style.width = node.dataset.width;
      node.style.zIndex = node.dataset.z || "";
      node.style.removeProperty("--lines");
    }
    // (Everything measured at once, as layOut put it, then changed, then measured once more for the reaches)
    const blocks = nodes.map((node) => {
      const title = node.querySelector(".timeBlockTitle");
      const style = getComputedStyle(node);
      return {
        node, title,
        short: node.dataset.short === "1",
        more: title ? title.scrollWidth - title.clientWidth : 0,
        left: node.offsetLeft, top: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight,
        room: node.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
        line: title ? parseFloat(getComputedStyle(title).lineHeight) || title.offsetHeight : 0
      };
    });
    for (const block of blocks) {
      if (block.short || block.more <= 1) continue;
      if (block.height > block.width) {
        block.node.classList.add("isUpright");
        block.upright = true;
      } else if (block.line > 0) {
        block.node.style.setProperty("--lines", String(Math.max(1, Math.floor(block.room / block.line))));
        block.node.classList.add("isWrapped");
      }
    }
    for (const block of blocks) block.titleBottom = block.title ? block.title.offsetTop + block.title.offsetHeight : 0;
    const reaches = [];
    const reaching = blocks.filter(block => block.short && block.more > 1).sort((a, b) => a.top - b.top || a.left - b.left);
    for (const block of reaching) {
      const right = block.left + block.width;
      const bottom = block.top + block.height;
      // (How far it can go each way: up to what has to stay in sight beside it, while they're both there)
      let most = areaWidth;
      let least = 0;
      const inSight = blocks.filter(other => other !== block && (other.upright || other.top + other.titleBottom > block.top))
        .map(other => ({ left: other.left, right: other.left + other.width, top: other.top, bottom: other.top + other.height }));
      for (const other of [...inSight, ...reaches]) {
        if (other.top >= bottom || other.bottom <= block.top) continue;
        if (other.left >= right - 1) most = Math.min(most, other.left);
        else if (other.right <= block.left + 1) least = Math.max(least, other.right);
        else {
          most = right;
          least = block.left;
        }
      }
      const wanted = block.width + block.more + 2;
      const to = Math.min(Math.max(most, right), block.left + wanted);
      const from = Math.max(Math.min(least, block.left), to - wanted);
      if (to - from <= block.width + 1) continue;
      block.node.style.left = `${(from / areaWidth) * 100}%`;
      block.node.style.width = `${((to - from) / areaWidth) * 100}%`;
      block.node.style.zIndex = ""; // (Over whatever it reaches across: budgetStyle.css .isReaching)
      block.node.classList.add("isReaching");
      reaches.push({ left: from, right: to, top: block.top, bottom });
    }
  }

  // Where the now-line goes among a day's entries as lines, on today: before the first one that starts later (all-day
  // ones come first), or after the last. Returns the index to put it at, or null for any other day.
  function nowIndex(parts, date) {
    const now = nowOn(date);
    if (now === null || parts.length === 0) return null;
    const later = parts.findIndex(part => !part.whole && part.start > now);
    return later === -1 ? parts.length : later;
  }

  // Draw a day's calendar entries into its cell, after the budget's lines, a line for each. The open day has them in
  // sections of their own (drawOpenSections). Nothing while the calendar shows only the budget.
  function renderDay(td, date) {
    const content = td.querySelector(".cell-content");
    if (!content) return;
    content.querySelectorAll(".fractalPart").forEach(node => node.remove());
    td.classList.remove("hasEvents");
    if (!data || view() === "budget") return;
    const parts = eventsOn(date);
    td.classList.toggle("hasEvents", parts.length > 0);
    if (!td.classList.contains("is-editing")) addLines(content, parts.map(eventLine));
    else if (CLASSIC_STYLE) {
      drawZoomedParts(td, content, parts, date);
      addLines(content, [expiresLine(date)].filter(Boolean));
    } else drawOpenSections(content.querySelector(".openBody"), parts, date);
  }

  // A day's calendar lines after its budget's (and before a Classic day's own buttons, which come last)
  function addLines(content, lines) {
    const buttons = content.querySelector(".cell-action-btn");
    lines.forEach(line => content.insertBefore(line, buttons));
  }

  // A Classic day zoomed in: a line for each entry (today's with the now-line among them), and its List switch. With List
  // off, the all-day ones in a row and then the times take the lines' place (classic.css).
  function drawZoomedParts(td, content, parts, date) {
    if (parts.length === 0) return;
    const lines = parts.map(eventLine);
    const nowAt = nowIndex(parts, date);
    if (nowAt !== null) lines.splice(nowAt, 0, nowLine(nowOn(date)));
    addLines(content, lines);
    const listSwitch = BudgetUI.checkboxField({ label: "List", checked: listMode() });
    listSwitch.el.classList.add("dayListSwitch", "fractalPart");
    listSwitch.input.addEventListener("change", () => {
      write(LIST_KEY, listSwitch.input.checked ? "1" : null);
      document.dispatchEvent(new CustomEvent("fractals:changed"));
    });
    content.insertBefore(listSwitch.el, content.querySelector(".lineEvent"));
    td.classList.toggle("eventsAsList", listMode());
    if (!listMode()) {
      const timed = parts.filter(part => !part.whole && !isMeal(part));
      const times = el("div", "dayTimes fractalPart");
      for (const part of parts.filter(item => item.whole && !isMeal(item))) {
        const chip = eventLine(part);
        chip.classList.remove("fractalPart");
        chip.classList.add("dayChip");
        times.append(chip);
      }
      if (timed.length > 0) times.append(timesBlock(timed, date));
      addLines(content, [times]);
    }
    // Each line (a List's, or an all-day one over the times) is a stop for the Tab key that Enter or Space opens, like
    // the budget's entries and the blocks (a line hidden behind the blocks is skipped)
    content.querySelectorAll(".lineEvent.fractalEvent").forEach(line => {
      line.tabIndex = 0;
      line.setAttribute("role", "button");
    });
  }

  // The open day's calendar entries (beside their hours, or as a list) and its meals, each a section with its name, while the
  // calendar shows them
  function drawOpenSections(body, parts, date) {
    if (!body) return;
    const shown = shows();
    const section = (name, title, ...more) => {
      const made = el("div", `${name} fractalPart`);
      const head = el("div", "openTitle");
      head.append(el("h3", "", title), ...more);
      made.append(head);
      body.append(made);
      return made;
    };
    // (Each entry's line is a stop for the Tab key that Enter or Space opens, like the budget's entries and the blocks)
    const line = (part) => {
      const made = eventLine(part);
      made.classList.remove("fractalPart");
      if (made.classList.contains("fractalEvent")) {
        made.tabIndex = 0;
        made.setAttribute("role", "button");
      }
      return made;
    };
    if (shown.calendar) {
      const events = parts.filter(part => !isMeal(part));
      const timed = events.filter(part => !part.whole);
      const asList = listMode();
      const toggle = (label, key, on, className) => {
        const field = BudgetUI.checkboxField({ label, checked: on });
        field.el.classList.add(className);
        field.input.dataset.stop = className;
        field.input.addEventListener("change", () => {
          write(key, field.input.checked ? "1" : null);
          document.dispatchEvent(new CustomEvent("fractals:changed"));
          requestAnimationFrame(() => document.querySelector(`td.is-editing .${className} input`)?.focus({ preventScroll: true }));
        });
        return field.el;
      };
      const switches = timed.length === 0 ? [] : [toggle("List", LIST_KEY, asList, "dayListSwitch"), ...(asList ? [] : [toggle("All 24 Hours", HOURS_KEY, allHours(), "dayHoursSwitch")])];
      const box = section("openHours", "Calendar", ...switches);
      if (events.length === 0) box.append(el("p", "panelHint", "Nothing on the calendar on this day."));
      else if (asList || timed.length === 0) {
        const lines = events.map(line);
        const nowAt = nowIndex(events, date);
        if (nowAt !== null) lines.splice(nowAt, 0, nowLine(nowOn(date)));
        box.append(...lines);
      } else {
        box.append(...events.filter(part => part.whole).map(line), timesBlock(timed, date));
      }
    }
    if (shown.meals) {
      const meals = parts.filter(isMeal);
      const box = section("openMeals", "Meals");
      if (meals.length === 0) box.append(el("p", "panelHint", "No meals on this day."));
      box.append(...meals.map(line));
      if (meals.some(isShortMeal)) {
        const more = el("a", "textLink", "See The Shopping List");
        more.href = "/menu/lists.html#list-shopping";
        box.append(more);
      }
      const expires = expiresLine(date);
      if (expires) {
        expires.classList.remove("fractalPart");
        box.append(expires);
      }
    }
  }

  // A day just opened (Open Day.js openDayOf, or Classic Days.js zoomDay, where its switch and times go in before it's
  // measured). While the calendar shows only its own entries with all 24 hours, the page then scrolls to the day's first
  // block when it's below the screen (the hours start at midnight, and most days start later).
  function dayZoomed(td) {
    const time = dayTime(td);
    if (CLASSIC_STYLE && time !== null) renderDay(td, new Date(time));
    if (view() !== "calendar" || !allHours()) return;
    const look = () => {
      const first = td.classList.contains("is-editing") ? td.querySelector(".timeBlock") : null;
      if (!first) return;
      const top = first.getBoundingClientRect().top;
      if (top > window.innerHeight * 0.7) window.scrollBy({ top: top - window.innerHeight * 0.35, behavior: window.lessMotion && window.lessMotion() ? "auto" : "smooth" });
    };
    // (Once a Classic day's zoom says it's done, so where the block is measured is where it stays: Layout.js)
    if (CLASSIC_STYLE) whenAnimationsDone(td).then(look);
    else look();
  }

  // An entry as it's kept, by its id (a linked fractal's, Holidays', or a meal, from the days drawn), or null. own: a
  // repeating one's day changed by itself (the day it would have landed), which is as that day is now.
  function keptEvent(id, own) {
    const event = (data && data.events.find(item => item.id === id)) || archived.get(id) || linkedEvents.get(id) || mealEvents.get(id);
    if (!event) return null;
    return own && event.own && event.own[own] ? ownView(event, own) : event;
  }

  // The entry a tapped line or block is: { event, day, gone (a repeating one's day that was negated or moved) }, or null
  function tapped(node) {
    const event = keptEvent(node.dataset.event, node.dataset.own);
    return event ? { event, day: node.dataset.day, gone: node.dataset.gone === "1" } : null;
  }

  // And its window
  function openTapped(node) {
    const found = tapped(node);
    if (!found) return null;
    return found.gone ? openGoneDay(node, found.event, found.day) : openEvent(node, found.event, found.day);
  }

  // Home's List Mode (Calendar Page.js): a day's calendar entries as lines, each a stop for the Tab key (none while the
  // calendar shows only the budget), and a tapped one opened, then the Pantry's foods that expire that day
  function listLines(date) {
    if (!data || view() === "budget") return [];
    const parts = eventsOn(date);
    const lines = parts.map((part) => {
      const line = eventLine(part);
      if (!line.classList.contains("fractalEvent")) return line;
      line.tabIndex = 0;
      line.setAttribute("role", "button");
      return line;
    });
    // (Today's have the now-line among them)
    const nowAt = nowIndex(parts, date);
    if (nowAt !== null) lines.splice(nowAt, 0, nowLine(nowOn(date)));
    const expires = expiresLine(date);
    return expires ? [...lines, expires] : lines;
  }
  const openLine = (node) => { openTapped(node); };

  // A tap on the open day's entry opens it
  document.addEventListener("click", (event) => {
    const node = event.target.closest && event.target.closest(".elastic-table .fractalEvent");
    const td = node && node.closest("td");
    if (!td || !td.classList.contains("is-editing") || td.classList.contains("isZoomClosing")) return;
    openTapped(node);
  });

  //#endregion

  // =====================================================================
  // #region LINKED FRACTALS (calendars from somewhere else, shown as fractals)
  // =====================================================================
  // A linked fractal shows another calendar's entries in its own name and color, and they can't be changed here: they come
  // from that calendar. It's kept with the budget (sheetsData.linked: see Linked Calendar Fractals in Process Budget.js),
  // as a calendar's subscription link or one of the connected calendars on the Budgets, Calendars & Spreadsheets page.
  // Calendars.js reads it through the API (at most every 15 minutes on this device, which keeps what it read for then, and
  // forgets it when it signs out) and works its repeating entries out for just the days being drawn. Home, that page, and
  // the Quick Calendar page show them (they load Calendars.js; the Quick Calendar page reads them through its key, never
  // seeing a link: budgetSheets); Settings doesn't. Linked entries have no alerts.

  const LINKED_PREFIX = "linked:";
  const LINKED_READ_MS = 15 * 60 * 1000;
  const LINKED_CACHE_KEY = "prismal_linked_reads"; // { id: { at, link, text } }: what this device read last of each
  const LINKED_CACHE_MAX = 1500000;               // A calendar's text is kept only when it's no longer than this
  const linkedReads = new Map(); // A linked fractal's id -> { calendar (parsed), at, link, problem }
  let linkedEvents = new Map();  // The linked entries worked out for the days drawn, by their id (for a tap)

  // The budget's Calendar Fractals settings (linked fractals, Holidays' color, the order): its sheetsData, or on the Quick
  // Calendar page, what the icon's answer says of them (no links: the API reads a linked one for it, store.readLinked)
  function budgetSheets() {
    if (store.quick) return data && data.sheets ? data.sheets : null;
    return typeof sheetsData !== "undefined" && sheetsData ? sheetsData : null;
  }

  // Can this page show linked fractals?
  const canLink = () => typeof Calendars !== "undefined" && !!budgetSheets();

  // The linked fractals, as fractals: [{ id ("linked:" and its own), name, color, linked (as it's kept) }]
  function linkedFractals() {
    if (!canLink()) return [];
    return (budgetSheets().linked || []).filter(item => !store.quick || item.readable).map(item => ({ id: LINKED_PREFIX + item.id, name: item.name, color: item.color, linked: item }));
  }
  const linkedFractal = (id) => linkedFractals().find(fractal => fractal.id === id) || null;

  // The link a linked fractal reads: its own, or its connected calendar's ("" when that's gone). On the Quick Calendar
  // page, which never has a link, a name for it ("quick:" and its id), which store.readLinked reads.
  function linkedSource(fractal) {
    const item = fractal.linked;
    if (store.quick) return `quick:${item.id}`;
    if (item.connection) return (typeof sheetConnectionById === "function" && sheetConnectionById(item.connection)?.link) || "";
    return item.link || "";
  }

  // Where it comes from, in words: a connected calendar's name, or "Its own link"
  function linkedFrom(fractal) {
    const connection = fractal.linked.connection && typeof sheetConnectionById === "function" ? sheetConnectionById(fractal.linked.connection) : null;
    return connection ? `The connected calendar ${connection.name}` : "Its own subscription link";
  }

  // What this device kept of its last reads
  function linkedCache() {
    try {
      const kept = JSON.parse(read(LINKED_CACHE_KEY) || "{}");
      return kept && typeof kept === "object" ? kept : {};
    } catch {
      return {};
    }
  }

  // Read the linked fractals (each one read in the last 15 minutes keeps that, unless force), all at once, drawing again as
  // each is in, so a slow calendar holds up only its own entries. A read that fails keeps the entries read before, and its
  // fractal says what went wrong. (Forced while one that isn't is going, it reads again after it: that one may leave out
  // what was read lately.)
  let linkedReading = null;
  let linkedForced = false;
  function readLinked({ force = false } = {}) {
    if (!canLink()) return Promise.resolve();
    if (linkedReading) return force && !linkedForced ? linkedReading.then(() => readLinked({ force })) : linkedReading;
    linkedForced = force;
    linkedReading = (async () => {
      // (What this device kept is read only when a fractal needs it, and written only when it changed: it can be large, and
      // this runs with every change to the budget)
      let cache = null;
      let cacheChanged = false;
      const keptReads = () => cache || (cache = linkedCache());
      const fractals = linkedFractals();
      const ids = new Set(fractals.map(fractal => fractal.id));
      let changed = false;
      const drawAgain = () => {
        if (!changed) return;
        changed = false;
        dayCache = new Map();
        linkedEvents = new Map();
        document.dispatchEvent(new CustomEvent("fractals:changed"));
      };
      const readOne = async (fractal) => {
        const link = linkedSource(fractal);
        const known = linkedReads.get(fractal.id);
        const now = Date.now();
        if (!link) {
          if (!known || known.problem !== "gone") changed = true;
          linkedReads.set(fractal.id, { calendar: null, at: now, link, problem: "gone" });
          return;
        }
        if (!force && known && known.link === link && now - known.at < LINKED_READ_MS) return;
        const kept = keptReads()[fractal.id];
        if (!force && !known && kept && kept.link === link && now - kept.at < LINKED_READ_MS && typeof kept.text === "string") {
          try {
            linkedReads.set(fractal.id, { calendar: Calendars.parseCalendar(kept.text), at: kept.at, link, problem: "" });
            changed = true;
            return;
          } catch {}
        }
        try {
          const text = store.quick ? await store.readLinked(fractal.linked.id) : await Calendars.readCalendarFile(link);
          const calendar = Calendars.parseCalendar(text);
          linkedReads.set(fractal.id, { calendar, at: now, link, problem: "" });
          if (text.length <= LINKED_CACHE_MAX) keptReads()[fractal.id] = { at: now, link, text };
          else delete keptReads()[fractal.id];
          cacheChanged = true;
        } catch (err) {
          // (A dropped connection is tried again next time; a problem the server named waits the 15 minutes)
          const lasting = !!(err && err.lasting);
          linkedReads.set(fractal.id, { calendar: known && known.link === link ? known.calendar : null, at: lasting ? now : 0, link, problem: (err && err.message) || "Couldn't read that calendar just now." });
        }
        changed = true;
        drawAgain();
      };
      const reads = fractals.map(readOne);
      await null; // (Until linkedReading is set, for anything the draw starts)
      drawAgain(); // What this device kept shows while the rest are read
      await Promise.all(reads);
      // (One that's no longer linked goes, and so does what was kept of it)
      for (const id of [...linkedReads.keys()]) {
        if (ids.has(id)) continue;
        linkedReads.delete(id);
        changed = true;
        keptReads();
      }
      if (cache) {
        for (const id of Object.keys(cache)) {
          if (ids.has(id)) continue;
          delete cache[id];
          cacheChanged = true;
        }
      }
      if (cacheChanged) {
        try { localStorage.setItem(LINKED_CACHE_KEY, JSON.stringify(cache)); } catch { try { localStorage.removeItem(LINKED_CACHE_KEY); } catch {} }
      }
      drawAgain();
    })().finally(() => { linkedReading = null; });
    return linkedReading;
  }

  // What a linked fractal's last read says went wrong, in words ("" for nothing)
  function linkedProblem(fractal) {
    const known = linkedReads.get(fractal.id);
    if (!known || !known.problem) return "";
    return known.problem === "gone" ? "Its connected calendar isn't there anymore. Edit it to pick another, or unlink it." : known.problem;
  }

  // A linked fractal's entries that are on any of the days from one through another, as entries (each happening once)
  const hhmm = (date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  function linkedEventsIn(fractal, from, to) {
    const known = linkedReads.get(fractal.id);
    if (!known || !known.calendar) return [];
    let found = [];
    try {
      found = Calendars.eventsBetween(known.calendar, dayOf(from), dayOf(to)).events;
    } catch (err) {
      console.error("Couldn't work out a linked calendar's entries:", err);
      return [];
    }
    const seen = new Map();
    return found.map(item => {
      let start;
      let end;
      let startTime = null;
      let endTime = null;
      if (item.allDay) {
        start = formatToYMD(item.date);
        end = formatToYMD(addDays(item.date, Math.max(1, item.days) - 1));
      } else {
        const begins = new Date(item.start);
        const ends = new Date(item.end);
        start = formatToYMD(begins);
        end = formatToYMD(ends);
        startTime = hhmm(begins);
        endTime = hhmm(ends);
      }
      const key = `${fractal.id}|${start}|${startTime || ""}|${item.title}`;
      const count = (seen.get(key) || 0) + 1;
      seen.set(key, count);
      const event = {
        id: count > 1 ? `${key}|${count}` : key, fractal: fractal.id, title: item.title || "(No title)", allDay: !!item.allDay, start, end, startTime, endTime,
        travel: 0, location: item.location ? { text: item.location } : null, notes: item.notes || "", linked: fractal.name
      };
      linkedEvents.set(event.id, event);
      return event;
    });
  }

  // Read a calendar before it's linked, so a link that doesn't open says so first: { ok } or { error }
  async function tryLink(link) {
    try {
      Calendars.parseCalendar(await Calendars.readCalendarFile(link));
      return { ok: true };
    } catch (err) {
      return { error: (err && err.message) || "Couldn't read that calendar. Check its link and try again." };
    }
  }

  // A color for a new fractal, linked or not: the next one in COLORS after the ones there
  function nextColor() {
    return COLORS[data ? (data.fractals.length + linkedFractals().length) % COLORS.length : 0];
  }

  // A linked fractal's window: its name, color, where it comes from, Read Again, Share, Save, and Unlink
  function openLinkedFractal(origin, fractal) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!(origin && origin.closest(".budgetPanel")),
      title: `Edit ${fractal.name}`,
      build(form, panel) {
        const name = BudgetUI.textField({ label: "Name", value: fractal.name, maxLength: LIMITS.fractalName });
        const color = colorField(fractal.color);
        const from = BudgetUI.field("Comes from", BudgetUI.noTranslate(el("p", "panelText", linkedFrom(fractal))), { hint: "Its entries can't be changed here: change them in that calendar, and they change here the next time it's read (at most 15 minutes later)." });
        const trouble = linkedProblem(fractal);
        form.append(name.el, color.el, from);
        if (trouble) form.append(el("p", "panelError linkedProblem", trouble));
        form.append(BudgetUI.buttonRow([
          { label: "Save", kind: "primary", type: "submit" },
          { label: "Read Again", onClick: async () => {
            panel.setBusy(true);
            await readLinked({ force: true });
            panel.setBusy(false);
            const problemNow = linkedProblem(fractal);
            if (problemNow) panel.setError(problemNow);
            else toast(`Read ${fractal.name} again.`);
          } },
          { label: "Share", onClick: (event) => openShare(event.currentTarget, fractal) },
          { label: "Unlink", kind: "danger", onClick: async () => {
            if (!window.confirm(`Unlink ${fractal.name}? Its entries leave your calendar (the calendar they come from stays as it is).`)) return;
            panel.setBusy(true);
            const result = await deleteLinkedFractal(fractal.linked.id);
            panel.setBusy(false);
            if (!result.ok) return panel.setError(result.message || "That didn't work. Please try again.");
            panel.close();
            toast(`${fractal.name} was unlinked.`);
            readLinked();
          } },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          if (!name.value()) return panel.setError("Give the calendar fractal a name.");
          panel.setBusy(true);
          const result = await saveLinkedFractal({ name: name.value(), color: color.value(), link: fractal.linked.link, connection: fractal.linked.connection }, fractal.linked.id);
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message || "Couldn't save it. Please try again.");
          panel.close();
          toast(`${name.value()} was saved.`);
          document.dispatchEvent(new CustomEvent("fractals:changed"));
        });
      }
    });
  }

  // Home and the Budgets, Calendars & Spreadsheets page read the linked fractals once the budget's in, when it changes (one
  // linked or unlinked), and when the page comes back into view
  if (window.workspaceReady && (window.PAGE === "home" || window.PAGE === "spreadsheets")) {
    window.workspaceReady.then((loaded) => { if (loaded) readLinked(); });
    document.addEventListener("budget:updated", () => readLinked());
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") readLinked(); });
  }

  //#endregion

  // =====================================================================
  // #region HOLIDAYS (a fractal of the year's holidays, on every budget's calendar)
  // =====================================================================
  // Holidays shows the days in Holidays.js, all day, every year. Its entries can't be added to, changed, or taken out, and
  // it's never the default; its color is the budget's (sheetsData.holidays: Process Budget.js saveHolidays), it moves in
  // the order like any fractal, and it's checked on Home or not (this device). It shows where linked fractals do.

  const HOLIDAYS_ID = "holidays";
  const HOLIDAYS_COLOR = "#c98a5a";
  const canHolidays = () => canLink() && typeof window.Holidays !== "undefined";

  // [Holidays, as a fractal: { id, name, color, holidays: true }], or [] where it doesn't show
  function holidayFractals() {
    if (!canHolidays()) return [];
    const sheets = budgetSheets();
    const kept = sheets.holidays && /^#[0-9a-f]{6}$/.test(sheets.holidays.color || "") ? sheets.holidays.color : HOLIDAYS_COLOR;
    return [{ id: HOLIDAYS_ID, name: "Holidays", color: kept, holidays: true }];
  }

  // Its entries on the days from one through another, as entries (each happening once, read only like a linked one's)
  function holidayEventsIn(from, to) {
    return window.Holidays.between(from, to).map(item => {
      const event = {
        id: `${HOLIDAYS_ID}|${item.day}|${item.title}`, fractal: HOLIDAYS_ID, title: item.title, allDay: true, start: item.day, end: item.day,
        startTime: null, endTime: null, travel: 0, location: null, notes: "", linked: "Holidays", holiday: true
      };
      linkedEvents.set(event.id, event);
      return event;
    });
  }

  // Its window: its color (its name and days are as they are), Save, and Cancel
  function openHolidays(origin, fractal) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!(origin && origin.closest(".budgetPanel")),
      title: "Edit Holidays",
      build(form, panel) {
        const color = colorField(fractal.color);
        form.append(
          el("p", "panelText", "The United States' federal holidays (with the day each is observed, when it falls on a weekend) and other days widely kept, every year, all day."),
          color.el,
          el("p", "panelHint", "Its days can't be added to, changed, or taken out. To hide them on this device, uncheck Holidays in Home's Calendar Fractals. Its color is kept with the budget."),
          BudgetUI.buttonRow([{ label: "Save", kind: "primary", type: "submit" }, { label: "Cancel", onClick: () => panel.close() }])
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          panel.setBusy(true);
          const result = await saveHolidays({ color: color.value() });
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message || "Couldn't save it. Please try again.");
          panel.close();
          toast("Holidays was saved.");
          dayCache = new Map();
          document.dispatchEvent(new CustomEvent("fractals:changed"));
        });
      }
    });
  }

  //#endregion

  // =====================================================================
  // #region MEALS (the budget's meals, from the Kitchen tab and New Entry's Meal: Kitchen.js)
  // =====================================================================
  // Meals is on every budget's calendar where Kitchen.js is (and on the Quick Calendar page, from its icon's answer). Its
  // entries are the budget's meals, all day, each on the days it lands on, and tapping one opens it (Kitchen UI.js). It
  // can't be deleted and is never the default; its color is the budget's (kitchenData.color: Kitchen.saveColor), it moves
  // in the order like any fractal, and it's checked on Home or not (this device).

  const MEALS_ID = "meals";
  let mealEvents = new Map(); // The meals as entries, by their id (for a tap)

  // (The meals are the budget's: a change to it can change which days have them)
  document.addEventListener("budget:updated", () => { dayCache = new Map(); });

  // [Meals, as a fractal: { id, name, color, meals: true }], or [] where it doesn't show
  function mealFractals() {
    if (!window.Kitchen) return [];
    return [{ id: MEALS_ID, name: "Meals", color: window.Kitchen.data().color, meals: true }];
  }

  // Its entries: every meal, as an entry that repeats the way the meal does (the days drawn are worked out from them). A
  // meal from a Quick Calendar icon that hasn't joined the budget yet is waiting (a dashed edge), like a calendar entry.
  function mealEventsIn() {
    mealEvents = new Map();
    return window.Kitchen.data().meals.map((meal) => {
      const shown = window.Kitchen.mealView(meal);
      // (A repeating meal's days of their own, as a repeating entry's: Dates.js Repeats)
      const own = meal.repeat && meal.own ? Object.fromEntries(Object.entries(meal.own).map(([day, kept]) => {
        if (kept.deleted || kept.moved) return [day, kept];
        const dayMeal = window.Kitchen.ownMeal(meal, day);
        const view = window.Kitchen.mealView(dayMeal);
        return [day, { title: window.Kitchen.mealTitle(dayMeal, view), allDay: true, start: kept.start, end: kept.start, startTime: null, endTime: null, location: null, travel: 0, notes: view.notes }];
      })) : null;
      const event = {
        id: `meal:${meal.id}`, fractal: MEALS_ID, title: window.Kitchen.mealTitle(meal, shown), allDay: true, start: meal.start, end: meal.start, startTime: null,
        endTime: null, travel: 0, location: null, notes: shown.notes, repeat: meal.repeat || null, until: meal.until || null,
        skip: meal.skip || [], ...(meal.repeat && meal.from ? { from: meal.from } : {}), ...(own ? { own } : {}),
        meal: meal.id, owned: true, ...(window.Kitchen.isWaiting(meal) ? { waiting: true } : {})
      };
      mealEvents.set(event.id, event);
      return event;
    });
  }

  // Its window: its color (its entries are the meals), Save, and Cancel
  function openMealsFractal(origin, fractal) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!(origin && origin.closest(".budgetPanel")),
      title: "Edit Meals",
      build(form, panel) {
        const color = colorField(fractal.color);
        form.append(
          el("p", "panelText", "Your budget's meal entries, from the Kitchen tab and New Entry's Meal."),
          color.el,
          el("p", "panelHint", "It can't be deleted. To hide its meals on this device, uncheck Meals in Home's Calendar Fractals. Its color is kept with the budget."),
          BudgetUI.buttonRow([{ label: "Save", kind: "primary", type: "submit" }, { label: "Cancel", onClick: () => panel.close() }])
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          panel.setBusy(true);
          const result = await window.Kitchen.saveColor(color.value());
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message || "Couldn't save it. Please try again.");
          panel.close();
          toast("Meals was saved.");
          dayCache = new Map();
          document.dispatchEvent(new CustomEvent("fractals:changed"));
        });
      }
    });
  }

  // The fractals that aren't the account's or the budget's Calendar Fractals: the linked ones, Holidays, and Meals
  const otherFractals = () => [...linkedFractals(), ...holidayFractals(), ...mealFractals()];
  const otherEventsIn = (fractal, from, to) => (fractal.meals ? mealEventsIn() : fractal.holidays ? holidayEventsIn(from, to) : linkedEventsIn(fractal, from, to));

  //#endregion

  // =====================================================================
  // #region THE FRACTAL LIST (the dropdown beside the calendar's buttons)
  // =====================================================================

  // A small button
  function button(label, kind, onClick, ariaLabel = "") {
    const node = el("button", `budgetButton ${kind}`.trim(), label);
    node.type = "button";
    if (ariaLabel) node.setAttribute("aria-label", ariaLabel);
    node.addEventListener("click", onClick);
    return node;
  }

  // =====================================================================
  // #region EXPORT AND UPLOAD (the Calendar Fractals card, on the Budgets, Calendars & Spreadsheets page)
  // =====================================================================
  // Export saves a fractal's entries as a file: .ics, which any calendar app opens (every entry, the packed ones too,
  // with its repeats: the API's own copy, /api/fractals/ics), or .csv, which spreadsheets and Google Calendar and Outlook
  // read (a row for each time an entry happens, through CSV_AHEAD_DAYS from today, since a CSV can't say how something
  // repeats). Upload reads a .ics or .csv file on this device (Calendars.js reads .ics) and adds its entries to the
  // fractal, up to LIMITS.importEvents at once (the API's /api/fractals/import checks each one, as it does one saved).
  // What a calendar app's repeat says that a Calendar Fractal can't follow (like every Monday and Wednesday) comes in as
  // its first time only, and the toast says how many did.

  const CSV_AHEAD_DAYS = 366;
  const CSV_COLUMNS = ["Subject", "Start Date", "Start Time", "End Date", "End Time", "All Day Event", "Description", "Location"];

  // A file this device saves
  function saveFile(name, text, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  // A file name from a fractal's name
  const fileNameOf = (name, ending) => `${String(name || "calendar").replace(/[^\p{L}\p{N}._ -]+/gu, "").trim().replace(/\s+/g, "-") || "calendar"}-${formatToYMD(today)}.${ending}`;

  // "MM/DD/YYYY" and "h:mm AM" (what Google Calendar's and Outlook's CSV files use)
  const csvDay = (date) => `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${date.getFullYear()}`;
  const csvTime = (date) => `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${date.getHours() < 12 ? "AM" : "PM"}`;
  const csvCell = (value) => {
    const text = String(value ?? "");
    // (A cell starting like a formula is kept as words, so a spreadsheet never runs it)
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };

  // The fractal's .ics (the API's), or null with a toast when it couldn't be had
  async function fractalIcs(fractal) {
    const result = await call(`/api/fractals/ics?fractal=${encodeURIComponent(fractal.id)}`);
    if (!result.ok || !result.data || typeof result.data.ics !== "string") {
      toast(result.data?.error || problem(result, "Couldn't get that calendar's entries. Please try again."), true);
      return null;
    }
    return result.data.ics;
  }

  // Its .ics as a .csv: a row for each time an entry happens, from its first entry through CSV_AHEAD_DAYS from today
  function icsToCsv(ics) {
    const calendar = Calendars.parseCalendar(ics);
    const starts = calendar.events.map(event => (event.start.allDay ? event.start.date : new Date(event.start.ms))).filter(date => !isNaN(date.getTime()));
    const first = starts.length ? new Date(Math.min(...starts.map(date => date.getTime()))) : today;
    const from = new Date(first.getFullYear(), first.getMonth(), first.getDate());
    const lastSingle = calendar.events.filter(event => !event.rule).map(event => (event.end.allDay ? event.end.date : new Date(event.end.ms)));
    const ahead = addDays(today, CSV_AHEAD_DAYS);
    const to = lastSingle.reduce((latest, date) => (date > latest ? date : latest), ahead);
    const rows = Calendars.eventsBetween(calendar, from, to).events;
    rows.sort((a, b) => (a.allDay ? a.date.getTime() : a.start) - (b.allDay ? b.date.getTime() : b.start));
    const lines = [CSV_COLUMNS.join(",")];
    for (const row of rows) {
      if (row.allDay) {
        const last = addDays(row.date, Math.max(1, row.days) - 1);
        lines.push([row.title, csvDay(row.date), "", csvDay(last), "", "True", row.notes, row.location].map(csvCell).join(","));
      } else {
        const start = new Date(row.start);
        const end = new Date(row.end);
        lines.push([row.title, csvDay(start), csvTime(start), csvDay(end), csvTime(end), "False", row.notes, row.location].map(csvCell).join(","));
      }
    }
    return { text: lines.join("\r\n") + "\r\n", count: rows.length };
  }

  // Export's window: the fractal as a calendar file or a spreadsheet, saved on this device
  function openExport(origin, fractal) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      title: `Export ${fractal.name}`,
      build(form, panel) {
        form.addEventListener("submit", (event) => event.preventDefault());
        const run = async (kind, pressed) => {
          pressed.disabled = true;
          const ics = await fractalIcs(fractal);
          pressed.disabled = false;
          if (ics === null) return;
          if (kind === "ics") {
            saveFile(fileNameOf(fractal.name, "ics"), ics, "text/calendar");
            toast(`${fractal.name} is downloading as a calendar file.`);
          } else {
            const { text, count } = icsToCsv(ics);
            saveFile(fileNameOf(fractal.name, "csv"), text, "text/csv");
            toast(`${fractal.name} is downloading as a spreadsheet: ${count} ${count === 1 ? "row" : "rows"}.`);
          }
          panel.close();
        };
        const ics = button("Calendar File (.ics)", "primary", (event) => run("ics", event.currentTarget));
        const csv = button("Spreadsheet (.csv)", "", (event) => run("csv", event.currentTarget));
        form.append(
          el("p", "panelText", "Save this fractal's entries as a file."),
          el("p", "panelHint", "A calendar file (.ics) opens in any calendar app (Apple, Google, Outlook), with every entry and how it repeats. A spreadsheet (.csv) has a row for each time an entry happens, through a year from today, in the columns Google Calendar and Outlook read."),
          BudgetUI.buttonRow([]),
        );
        form.lastElementChild.append(ics, csv, button("Cancel", "", () => panel.close()));
        if (typeof Calendars === "undefined") csv.disabled = true;
      }
    });
  }

  // ---- Reading a file ----

  // CSV text -> rows of cells (quotes, doubled quotes, and line breaks inside quotes)
  function csvRows(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const body = String(text || "").replace(/^﻿/, "");
    for (let i = 0; i < body.length; i++) {
      const char = body[i];
      if (quoted) {
        if (char === '"' && body[i + 1] === '"') { cell += '"'; i++; }
        else if (char === '"') quoted = false;
        else cell += char;
      } else if (char === '"') quoted = true;
      else if (char === ",") { row.push(cell); cell = ""; }
      else if (char === "\n" || char === "\r") {
        if (char === "\r" && body[i + 1] === "\n") i++;
        row.push(cell);
        if (row.some(value => value.trim())) rows.push(row);
        row = [];
        cell = "";
      } else cell += char;
    }
    row.push(cell);
    if (row.some(value => value.trim())) rows.push(row);
    return rows;
  }

  const SLASH_DAY = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/; // A day written with slashes

  // A day typed in a CSV ("MM/DD/YYYY", "YYYY-MM-DD", either with a time after it) -> a Date, or null. dayFirst: the file
  // writes "DD/MM/YYYY" (a spreadsheet saved outside the US: see readCsvEntries).
  function csvDate(text, dayFirst = false) {
    const value = String(text || "").trim();
    let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value);
    if (match) return realDate(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    match = SLASH_DAY.exec(value);
    if (!match) return null;
    const [month, day] = dayFirst ? [match[2], match[1]] : [match[1], match[2]];
    return realDate(match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]), Number(month) - 1, Number(day));
  }

  // The day, or null when it isn't a real one (like 02/30)
  function realDate(year, month, day) {
    const date = new Date(year, month, day);
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? date : null;
  }

  // A time typed in a CSV ("1:30 PM", "13:30", or after a day: "2026-12-01 13:30") -> "HH:MM", or null. (A time is at a
  // cell's end, so only its last few characters are read.)
  function csvClock(text) {
    const match = /(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])?\s*$/.exec(String(text || "").trim().slice(-20));
    if (!match) return null;
    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (match[3]) {
      if (hours < 1 || hours > 12) return null;
      hours = (hours % 12) + (/p/i.test(match[3]) ? 12 : 0);
    }
    if (hours > 23 || minutes > 59) return null;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  // The words a calendar file can have, kept to what an entry keeps
  const fileWords = (text, most) => String(text || "").trim().slice(0, most);
  const deviceZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

  // An entry as the API takes one, from a day, its times (null for all day), and its words
  function fileEntry({ title, start, end, startTime = null, endTime = null, location = "", notes = "", repeat = null, until = null, skip = [] }) {
    const allDay = !startTime;
    let last = end && end >= start ? end : start;
    let endClock = endTime;
    if (!allDay && (!endClock || (formatToYMD(last) === formatToYMD(start) && endClock <= startTime))) {
      // (No end, or one before it starts: an hour)
      const [hours, minutes] = startTime.split(":").map(Number);
      const after = new Date(start.getFullYear(), start.getMonth(), start.getDate(), hours + 1, minutes);
      last = new Date(after.getFullYear(), after.getMonth(), after.getDate());
      endClock = `${String(after.getHours()).padStart(2, "0")}:${String(after.getMinutes()).padStart(2, "0")}`;
    }
    return {
      title: fileWords(title, MAX_TITLE) || "Untitled",
      allDay,
      start: formatToYMD(start),
      startTime: allDay ? null : startTime,
      end: formatToYMD(last),
      endTime: allDay ? null : endClock,
      zone: deviceZone(),
      location: location ? { text: fileWords(location, LIMITS.location) } : null,
      travel: 0,
      repeat,
      until,
      skip,
      alerts: [],
      notes: fileWords(notes, MAX_NOTES)
    };
  }

  // A CSV's entries: its first row names the columns (Subject or Title, Start Date, Start Time, End Date, End Time, All
  // Day Event, Description, Location: the ones calendar apps write, in any order). { entries, problems }
  function readCsvEntries(text) {
    const rows = csvRows(text);
    if (rows.length < 2) return { entries: [], problems: 0 };
    const head = rows[0].map(name => name.trim().toLowerCase());
    const find = (...names) => head.findIndex(name => names.includes(name));
    const at = {
      title: find("subject", "title", "summary", "name", "event"),
      startDate: find("start date", "start", "date", "start day"),
      startTime: find("start time"),
      endDate: find("end date", "end", "end day"),
      endTime: find("end time"),
      allDay: find("all day event", "all day", "all-day"),
      notes: find("description", "notes", "note", "details"),
      location: find("location", "where", "place")
    };
    if (at.startDate < 0) return { entries: [], problems: rows.length - 1, noColumns: true };
    // (Days written with slashes go month first, unless one of them can only be day first, like 25/12/2026)
    const dayFirst = rows.slice(1).some(row => [at.startDate, at.endDate].some(index => Number(SLASH_DAY.exec(String(row[index] ?? "").trim())?.[1]) > 12));
    const entries = [];
    let problems = 0;
    for (const row of rows.slice(1)) {
      const cell = (key) => (at[key] >= 0 ? String(row[at[key]] ?? "") : "");
      const start = csvDate(cell("startDate"), dayFirst);
      if (!start) {
        problems++;
        continue;
      }
      const end = csvDate(cell("endDate"), dayFirst) || start;
      const allDay = /^(true|yes|1|y)$/i.test(cell("allDay").trim());
      const startTime = allDay ? null : csvClock(cell("startTime")) || csvClock(cell("startDate"));
      const endTime = startTime ? csvClock(cell("endTime")) || csvClock(cell("endDate")) : null;
      entries.push(fileEntry({ title: cell("title"), start, end, startTime, endTime, location: cell("location"), notes: cell("notes") }));
    }
    return { entries, problems };
  }

  // An .ics file's entries. Each repeat a Calendar Fractal can follow (every so many days, weeks, months, or years, on
  // the day it starts, until a day or for so many times) keeps it; any other comes in as its first time (counted in
  // firstOnly). A day of a repeat that was changed comes in as an entry of its own, with that day left out of the repeat.
  function readIcsEntries(text) {
    const calendar = Calendars.parseCalendar(text);
    const ymd = (time) => formatToYMD(time.allDay ? time.date : new Date(time.ms));
    const changedDays = new Map();
    for (const event of calendar.events) {
      if (event.recurrenceId && event.uid) changedDays.set(event.uid, [...(changedDays.get(event.uid) || []), ymd(event.recurrenceId)]);
    }
    const entries = [];
    let firstOnly = 0;
    for (const event of calendar.events) {
      if (event.cancelled) continue;
      const startAt = event.start.allDay ? event.start.date : new Date(event.start.ms);
      const start = new Date(startAt.getFullYear(), startAt.getMonth(), startAt.getDate());
      let end;
      let startTime = null;
      let endTime = null;
      if (event.start.allDay) {
        // (An all-day event's end is the day after its last)
        end = addDays(event.end.date, -1);
      } else {
        const endAt = new Date(event.end.ms);
        end = new Date(endAt.getFullYear(), endAt.getMonth(), endAt.getDate());
        startTime = `${String(startAt.getHours()).padStart(2, "0")}:${String(startAt.getMinutes()).padStart(2, "0")}`;
        endTime = `${String(endAt.getHours()).padStart(2, "0")}:${String(endAt.getMinutes()).padStart(2, "0")}`;
      }
      let repeat = null;
      let until = null;
      let skip = [];
      const rule = event.recurrenceId ? null : event.rule;
      if (rule) {
        repeat = followableRepeat(rule, start);
        if (!repeat) firstOnly++;
        else {
          if (rule.until) {
            until = untilDay(rule.until);
          } else if (rule.count) {
            const times = Math.max(0, rule.count - 1) * repeat.count;
            until = formatToYMD(repeat.unit === "days" ? addDays(start, times) : repeat.unit === "weeks" ? addDays(start, times * 7) : addMonths(start, times));
          }
          if (until && until < formatToYMD(start)) until = formatToYMD(start);
          skip = [...new Set([...event.except.map(ymd), ...(changedDays.get(event.uid) || [])])].sort().slice(0, LIMITS.eventSkips);
        }
      }
      entries.push(fileEntry({ title: event.title, start, end, startTime, endTime, location: event.location, notes: event.notes, repeat, until, skip }));
    }
    return { entries, firstOnly, name: calendar.name };
  }

  // A repeat's UNTIL ("YYYYMMDD", or with a time: one ending in Z is UTC) -> the day it is here, "YYYY-MM-DD", or null
  function untilDay(text) {
    const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(String(text || "").trim());
    if (!match) return null;
    const [, y, m, d, hh = "0", mm = "0", ss = "0", utc] = match;
    const date = utc ? new Date(Date.UTC(+y, +m - 1, +d, +hh, +mm, +ss)) : new Date(+y, +m - 1, +d);
    return isNaN(date.getTime()) ? null : formatToYMD(date);
  }

  // A rule a Calendar Fractal can follow as { count, unit }, or null
  function followableRepeat(rule, start) {
    if (rule.other || rule.bySetPos.length || rule.byMonth.length > 1) return null;
    const weekday = start.getDay();
    const onlyItsWeekday = rule.byDay.length === 0 || (rule.byDay.length === 1 && rule.byDay[0].day === weekday && !rule.byDay[0].n);
    const onlyItsDate = rule.byMonthDay.length === 0 || (rule.byMonthDay.length === 1 && rule.byMonthDay[0] === start.getDate());
    const most = LIMITS.frequencyCount;
    if (rule.freq === "DAILY" && rule.byDay.length === 0 && rule.byMonthDay.length === 0) return { count: Math.min(most, rule.interval), unit: "days" };
    if (rule.freq === "WEEKLY" && onlyItsWeekday && rule.byMonthDay.length === 0) return { count: Math.min(most, rule.interval), unit: "weeks" };
    if (rule.freq === "MONTHLY" && rule.byDay.length === 0 && onlyItsDate) return { count: Math.min(most, rule.interval), unit: "months" };
    if (rule.freq === "YEARLY" && rule.byDay.length === 0 && onlyItsDate && (rule.byMonth.length === 0 || rule.byMonth[0] === start.getMonth() + 1) && rule.interval * 12 <= most) return { count: rule.interval * 12, unit: "months" };
    return null;
  }

  // Upload's window: a .ics or .csv file picked on this device, read here, its entries added to the fractal
  function openUpload(origin, fractal) {
    BudgetUI.openPanel({
      origin,
      size: "small",
      title: `Upload To ${fractal.name}`,
      build(form, panel) {
        let read = null;
        const file = el("input", "fractalUploadFile");
        file.type = "file";
        file.accept = ".ics,.csv,text/calendar,text/csv";
        file.setAttribute("aria-label", "A calendar file (.ics or .csv)");
        const found = el("p", "panelText fractalUploadFound");
        found.setAttribute("aria-live", "polite");
        const upload = button("Upload", "primary", () => send(upload));
        upload.disabled = true;
        file.addEventListener("change", async () => {
          read = null;
          upload.disabled = true;
          found.textContent = "";
          panel.setError("");
          const picked = file.files[0];
          if (!picked) return;
          if (picked.size > LIMITS.importFileBytes) return panel.setError(`That file is too big. Pick one under ${Math.round(LIMITS.importFileBytes / 1048576)} MB.`);
          let text = "";
          try {
            text = await picked.text();
          } catch {
            return panel.setError("That file couldn't be read. Pick a .ics or .csv file.");
          }
          const isIcs = /^﻿?\s*BEGIN:VCALENDAR/i.test(text) || /\.ics$/i.test(picked.name);
          if (isIcs && typeof Calendars === "undefined") return panel.setError("Calendar files can't be read on this page. Please refresh and try again.");
          const got = isIcs ? readIcsEntries(text) : readCsvEntries(text);
          if (got.noColumns) return panel.setError("That spreadsheet has no Start Date column. Its first row has to name its columns, like Subject, Start Date, Start Time, End Date, and End Time.");
          if (got.entries.length === 0) return panel.setError("That file has no calendar entries to add.");
          if (got.entries.length > LIMITS.importEvents) return panel.setError(`That file has ${got.entries.length.toLocaleString()} entries. A file can add up to ${LIMITS.importEvents} at once: split it into smaller files.`);
          read = got;
          const count = got.entries.length;
          found.textContent = `${count} ${count === 1 ? "entry" : "entries"} found${got.problems ? ` (${got.problems} ${got.problems === 1 ? "row" : "rows"} without a day it starts left out)` : ""}. Upload adds ${count === 1 ? "it" : "them"} to ${fractal.name}.`;
          upload.disabled = false;
        });
        async function send(pressed) {
          if (!read) return;
          pressed.disabled = true;
          const result = await change("import", { fractal: fractal.id, events: read.entries });
          if (!result.ok || result.data?.error) {
            pressed.disabled = false;
            return panel.setError(result.data?.error || problem(result, "Couldn't add those entries. Please try again."));
          }
          const added = result.data.imported || 0;
          const left = (result.data.skipped || 0);
          const notes = [left ? `${left} couldn't be read and ${left === 1 ? "was" : "were"} left out` : "", read.firstOnly ? `${read.firstOnly} that repeat in a way a fractal can't follow came in as their first time only` : ""].filter(Boolean);
          panel.close();
          toast(`Added ${added} ${added === 1 ? "entry" : "entries"} to ${fractal.name}.${notes.length ? ` ${notes.join("; ")}.` : ""}`, notes.length > 0);
        }
        form.addEventListener("submit", (event) => event.preventDefault());
        form.append(
          el("p", "panelText", `Add a calendar file's entries to ${fractal.name}.`),
          el("p", "panelHint", "A calendar file (.ics) from any calendar app, or a spreadsheet (.csv) whose first row names its columns (Subject, Start Date, Start Time, End Date, End Time, All Day Event, Description, Location, like Google Calendar's and Outlook's). The file is read on this device. Entries come in with no alerts, and times are this device's."),
          file,
          found,
          BudgetUI.buttonRow([])
        );
        form.lastElementChild.append(upload, button("Cancel", "", () => panel.close()));
      }
    });
  }

  //#endregion

  // A fractal's color as a small round swatch
  function swatch(color) {
    const dot = el("span", "fractalSwatch");
    dot.style.background = color;
    dot.setAttribute("aria-hidden", "true");
    return dot;
  }

  // One fractal in the list: a checkbox (it shows on the calendar while it's checked), its color and name, and Edit
  function fractalItem(fractal) {
    const item = el("li", "budgetItem fractalItem");
    const label = el("label", "fractalCheck");
    const box = el("input");
    box.type = "checkbox";
    box.checked = isShown(fractal.id);
    box.dataset.fractal = String(fractal.id);
    box.addEventListener("change", () => setShown(fractal.id, box.checked));
    const name = el("span", "budgetName", fractal.name);
    name.translate = false;
    label.append(box, swatch(fractal.color), name);
    // (A linked one says so, and what went wrong reading it, if anything did)
    if (fractal.linked) label.append(el("span", "budgetDetail fractalLinkedNote", linkedProblem(fractal) ? "Linked: couldn't read it" : "Linked"));
    // (One that's the budget's says so; one shared with the account says whose, and whether it can change it)
    if (fractal.perBudget) label.append(el("span", "budgetDetail fractalLinkedNote", fractal.canChange === false ? "The budget's, to look at" : "The budget's"));
    if (fractal.sharedBy) label.append(BudgetUI.noTranslate(el("span", "budgetDetail fractalLinkedNote", `${fractal.sharedBy}'s${fractal.canChange === false ? ", to look at" : ""}`)));
    item.append(label);
    if (fractal.linked) item.append(button("Edit", "budgetShare", (event) => openLinkedFractal(event.currentTarget, fractal), `Edit ${fractal.name}`));
    else if (fractal.sharedBy && !store.quick) item.append(button("Leave", "budgetShare", () => leaveShared(fractal), `Take ${fractal.name} off your calendar`));
    else if (fractal.id !== SHARED && !store.quick && fractal.canChange !== false) item.append(button("Edit", "budgetShare", (event) => openFractal(event.currentTarget, fractal), `Edit ${fractal.name}`));
    return item;
  }

  // A fractal shared with the account, taken off its calendar (its owner can share it again)
  async function leaveShared(fractal) {
    if (!window.confirm(`Take ${fractal.name} off your calendar? ${fractal.sharedBy} can share it with you again.`)) return;
    const result = await change("people/decline", { fractal: fractal.id });
    if (!result.ok) return toast(problem(result, "That didn't work. Please try again."), true);
    if (result.data.error) return toast(result.data.error, true);
    toast(`${fractal.name} is off your calendar.`);
  }

  // A whole fractal someone shared with the account: whose, and Join or Decline
  function fractalInvitationItem(invitation) {
    const item = el("li", "budgetItem isInvitation");
    const about = el("div", "budgetOpen");
    const name = el("span", "budgetName", invitation.name);
    name.translate = false;
    about.append(name, BudgetUI.noTranslate(el("span", "budgetDetail", `${invitation.owner}'s calendar fractal${invitation.canEdit ? "" : ", to look at"}, for you to join`)));
    const buttons = el("div", "budgetInvitationButtons");
    const answer = async (route) => {
      const result = await change(route, { fractal: invitation.id });
      if (!result.ok) return toast(problem(result, "That didn't work. Please try again."), true);
      if (result.data.error) return toast(result.data.error, true);
      toast(route === "people/join" ? `${invitation.name} is on your calendar.` : `You declined ${invitation.name}.`);
    };
    buttons.append(button("Join", "primary", () => answer("people/join"), `Join ${invitation.name}`), button("Decline", "", () => answer("people/decline"), `Decline ${invitation.name}`));
    item.append(about, buttons);
    return item;
  }

  // An entry someone shared with the account: whose, when, and Join or Decline
  function invitationItem(invitation) {
    const item = el("li", "budgetItem isInvitation");
    const about = el("div", "budgetOpen");
    const name = el("span", "budgetName", invitation.title);
    name.translate = false;
    const when = invitation.start ? ` on ${showDate(dayOf(invitation.start))}` : "";
    about.append(name, el("span", "budgetDetail", `From ${invitation.owner}${when}, for you to join`));
    const buttons = el("div", "budgetInvitationButtons");
    const answer = async (route) => {
      const result = await change(route, { event: invitation.id });
      if (!result.ok) return toast(problem(result, "That didn't work. Please try again."), true);
      if (result.data.error) return toast(result.data.error, true);
      toast(route === "join" ? `${invitation.title} is on your calendar, under Shared With You.` : `You declined ${invitation.title}.`);
    };
    buttons.append(button("Join", "primary", () => answer("join"), `Join ${invitation.title}`), button("Decline", "", () => answer("decline"), `Decline ${invitation.title}`));
    item.append(about, buttons);
    return item;
  }

  // Does the account have entries shared with it?
  const hasShared = () => !!data && data.events.some(event => event.fractal === SHARED);

  // The list's sections (the account's fractals, Shared With You, and invitations), into a box
  function fillList(box) {
    box.replaceChildren();
    if (!data) {
      box.append(el("p", "panelHint", "Loading your calendar..."));
      return;
    }
    const section = (heading, items) => {
      if (items.length === 0) return;
      box.append(el("h4", "budgetListHeading", heading));
      const list = el("ul", "budgetList");
      list.append(...items);
      box.append(list);
    };
    const yours = inOrder([...data.fractals.filter(fractal => !fractal.sharedBy), ...holidayFractals(), ...mealFractals()]);
    const linked = inOrder(linkedFractals());
    const shared = [...inOrder(data.fractals.filter(fractal => fractal.sharedBy)), ...(hasShared() ? [{ id: SHARED, name: "Shared With You", color: SHARED_COLOR }] : [])];
    // (With more than one, a box at the top checks or unchecks them all: half checked while only some show)
    const listed = [...yours, ...linked, ...shared];
    if (listed.length > 1) {
      const showing = listed.filter(fractal => isShown(fractal.id)).length;
      const label = el("label", "fractalCheck fractalCheckAll");
      const all = el("input");
      all.type = "checkbox";
      all.dataset.fractal = "all";
      all.checked = showing === listed.length;
      all.indeterminate = showing > 0 && showing < listed.length;
      all.addEventListener("change", () => setAllShown(listed.map(fractal => fractal.id), all.checked));
      label.append(all, el("span", "budgetName", "All"));
      const item = el("li", "budgetItem fractalItem");
      item.append(label);
      const list = el("ul", "budgetList fractalAllList");
      list.append(item);
      box.append(list);
    }
    section("Yours", yours.map(fractalItem));
    section("Linked", linked.map(fractalItem));
    section("Shared With You", shared.map(fractalItem));
    section("Invitations", [...data.fractalInvitations.map(fractalInvitationItem), ...data.invitations.map(invitationItem)]);
  }

  // The picker's words: how many fractals show, and a dot while invitations wait
  function showPicker(picker) {
    if (!picker) return;
    const linked = otherFractals();
    const all = data ? data.fractals.length + linked.length + (hasShared() ? 1 : 0) : 0;
    const shown = data ? data.fractals.filter(fractal => isShown(fractal.id)).length + linked.filter(fractal => isShown(fractal.id)).length + (hasShared() && isShown(SHARED) ? 1 : 0) : 0;
    const invitations = data ? data.invitations.length + data.fractalInvitations.length : 0;
    picker.querySelector(".budgetPickerName").textContent = "Calendar Fractals";
    picker.querySelector(".budgetPickerDot").hidden = invitations === 0;
    const waiting = invitations > 0 ? ` ${invitations} invitation${invitations === 1 ? "" : "s"}.` : "";
    picker.setAttribute("aria-label", `Calendar Fractals: ${shown} of ${all} showing.${waiting} Pick which show`);
    // (Modern's Home has the picker in a window, View: the button that opens it has the dot too)
    const opener = document.querySelector(`[data-toggle="${picker.closest(".toolBox")?.id}"]`);
    if (!opener) return;
    opener.querySelector(".budgetPickerDot").hidden = invitations === 0;
    if (waiting) opener.setAttribute("aria-label", `${opener.textContent.trim()}:${waiting}`);
    else opener.removeAttribute("aria-label");
  }

  // Wire the dropdown button beside the calendar's buttons
  function wirePicker(picker) {
    picker.innerHTML = '<span class="budgetPickerName"></span><span class="budgetPickerDot" hidden></span><span class="budgetPickerArrow" aria-hidden="true">▾</span>';
    picker.setAttribute("aria-haspopup", "dialog");
    picker.setAttribute("aria-expanded", "false");
    picker.addEventListener("click", () => openList(picker));
    showPicker(picker);
    document.addEventListener("fractals:changed", () => showPicker(picker));
  }

  let listPanel = null;

  // The list drops down under the picker: check the fractals to show, edit one, answer invitations, or make a new one
  function openList(picker) {
    if (listPanel && listPanel.panel.isConnected && !listPanel.panel.classList.contains("isClosing")) {
      BudgetUI.closeAllPanels();
      return;
    }
    let refill = null;
    listPanel = BudgetUI.openPanel({
      origin: picker,
      size: "small",
      title: "Calendar Fractals",
      help: "fractals",
      build(form, panel) {
        panel.panel.classList.add("budgetsPanel", "fractalsPanel");
        const box = el("div", "budgetLists");
        fillList(box);
        form.append(el("p", "panelHint", "Checked ones show on the calendar."), box);
        if (!store.quick) {
          form.append(BudgetUI.buttonRow([
            { label: "New Calendar Fractal", kind: "primary", onClick: (event) => openFractal(event.currentTarget, null) },
            { label: "Manage", onClick: () => { window.location.href = "/menu/spreadsheets.html#fractals"; } }
          ]));
        }
        // (Drawn again with every change: a box that had the focus keeps it)
        refill = () => {
          const focused = box.contains(document.activeElement) ? document.activeElement.dataset.fractal : null;
          fillList(box);
          if (focused) box.querySelector(`input[data-fractal="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
        };
        document.addEventListener("fractals:changed", refill);
      }
    });
    picker.setAttribute("aria-expanded", "true");
    watchClosed(listPanel, () => {
      picker.setAttribute("aria-expanded", "false");
      document.removeEventListener("fractals:changed", refill);
    });
    load(true); // (Shown as it was, then as it is now)
  }

  // Run done once a panel has closed (Budget UI.js takes it off the page)
  function watchClosed(panelApi, done) {
    const watcher = new MutationObserver(() => {
      if (panelApi.panel.isConnected && !panelApi.panel.classList.contains("isClosing")) return;
      watcher.disconnect();
      done();
    });
    watcher.observe(panelApi.panel, { attributes: true, attributeFilter: ["class"] });
    if (panelApi.panel.parentNode) watcher.observe(panelApi.panel.parentNode, { childList: true });
  }

  // A color to pick: the site's swatches, and a box for any other (Budget UI.js, which prisms' cards use too)
  function colorField(value) {
    return BudgetUI.colorField(value, { hint: "Its entries show in this color on the calendar." });
  }

  // A fractal's window: its name and color (and for one that's there already, Share and Delete). A calendar from somewhere
  // else is linked from Automated Calendars & Paychecks instead (Calendars Page.js), and a linked one opens its own window.
  function openFractal(origin, fractal) {
    if (fractal && fractal.linked) return openLinkedFractal(origin, fractal);
    if (fractal && fractal.holidays) return openHolidays(origin, fractal);
    if (fractal && fractal.meals) return openMealsFractal(origin, fractal);
    BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: !!(origin && origin.closest(".budgetPanel")),
      title: fractal ? `Edit ${fractal.name}` : "New Calendar Fractal",
      build(form, panel) {
        const name = BudgetUI.textField({ label: "Name", value: fractal ? fractal.name : "", placeholder: "Like Work or Family", maxLength: LIMITS.fractalName });
        const color = colorField(fractal ? fractal.color : nextColor());
        // (A new one is the budget's to start, or the account's own: the switch on each in the manager changes it later)
        const perBudget = fractal ? null : perBudgetSwitch(true);
        const buttons = [{ label: fractal ? "Save" : "Make It", kind: "primary", type: "submit" }, { label: "Cancel", onClick: () => panel.close() }];
        if (fractal) buttons.splice(1, 0, { label: "Share", onClick: (event) => openShare(event.currentTarget, fractal) });
        if (fractal && data.fractals.filter(item => !item.sharedBy).length > 1) {
          buttons.push({ label: "Delete", kind: "danger", onClick: async () => {
            const count = entriesIn(fractal);
            const everyone = fractal.perBudget && typeof budgetInfo !== "undefined" && budgetInfo && budgetInfo.shared ? ", for everyone in this budget" : "";
            if (!window.confirm(`Delete ${fractal.name}${count > 0 ? ` and its ${count} ${count === 1 ? "entry" : "entries"}` : ""}${everyone}? This can't be undone.`)) return;
            panel.setBusy(true);
            const result = await change("delete", { id: fractal.id });
            panel.setBusy(false);
            if (!result.ok) return panel.setError(problem(result, "Couldn't delete it. Please try again."));
            panel.close();
            toast(`${fractal.name} was deleted.`);
          } });
        }
        form.append(name.el, color.el, ...(perBudget ? [perBudget.el] : []), BudgetUI.buttonRow(buttons));
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          panel.setError("");
          if (!name.value()) return panel.setError("Give the calendar fractal a name.");
          panel.setBusy(true);
          if (perBudget && perBudget.value() && !(await sharedBudgetOkay(true))) return panel.setBusy(false);
          const result = await change("save", { ...(fractal ? { id: fractal.id } : { perBudget: perBudget.value() }), name: name.value(), color: color.value() });
          panel.setBusy(false);
          if (!result.ok) return panel.setError(problem(result, "Couldn't save it. Please try again."));
          panel.close();
          toast(fractal ? `${name.value()} was saved.` : `${name.value()} is in your calendar fractals.`);
        });
      }
    });
  }

  // The Per Budget switch (on: the budget's, which everyone it's shared with sees and changes, only while it's open; off:
  // the account's own, in every budget, which only it sees), with its ?
  function perBudgetSwitch(on) {
    const toggle = BudgetUI.checkboxField({ label: "Per Budget", checked: on });
    const box = el("div", "perBudgetSwitch");
    box.append(toggle.el); // (Its ? goes beside it, so it needs a place first)
    const help = el("div", "");
    help.append(
      el("p", "", "On, it's this budget's: it shows only while this budget is open, and everyone the budget is shared with sees it and can add to it, change it, or delete it. Its entries' alerts go to all of them."),
      el("p", "", "Off, it's your own: it shows in every budget you open, and only you see it."),
      el("p", "", "Turning it off takes it out of the budget for everyone else (it's yours from then on).")
    );
    BudgetUI.addSwitchHelp(toggle.el, "What Per Budget does", help);
    return { el: box, input: toggle.input, value: toggle.value };
  }

  // In a budget that's shared, a fractal going in or out of it is everyone's business: ask first (true: go ahead)
  async function sharedBudgetOkay(on, fractalName = "") {
    const shared = typeof budgetInfo !== "undefined" && budgetInfo && budgetInfo.shared;
    if (!shared) return true;
    return window.confirm(on
      ? `Everyone this budget is shared with will see ${fractalName || "this fractal"} and its entries, and can change them. Go ahead?`
      : `${fractalName} will be yours alone, so it leaves this budget for everyone else. Go ahead?`);
  }

  // A fractal becomes the budget's (on) or the account's own (off): { ok }
  async function setPerBudget(fractal, on) {
    if (!(await sharedBudgetOkay(on, fractal.name))) return { ok: false, asked: true };
    const result = await change("budget", { id: fractal.id, on });
    if (!result.ok || result.data?.error) {
      toast(result.data?.error || problem(result, "Couldn't change it. Please try again."), true);
      return { ok: false };
    }
    toast(on ? `${fractal.name} is this budget's now.` : `${fractal.name} is your own now, in every budget.`);
    return { ok: true };
  }

  //#endregion

  // =====================================================================
  // #region A CALENDAR ENTRY'S FORM
  // =====================================================================

  // This device's time zone (kept with an entry, for its alerts and the calendar link)
  function timeZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
  }

  // "HH:MM" for some minutes after midnight
  const clock = (minutes) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

  // A time box, with the site's time picker (Dates.js TimePicker), always holding a time
  function timeBox(value, label) {
    const input = el("input", "textInput timeInput");
    input.type = "time";
    input.step = 300;
    input.value = value;
    input.setAttribute("aria-label", label);
    window.TimePicker?.attach(input, { label, required: true });
    return input;
  }

  // Where an entry is, as typed. value(): { text } or null. maps: with Open In Maps under the box while it has a place
  // (an entry's, not a shard's)
  function locationField(location, { maps = false } = {}) {
    const field = BudgetUI.textField({ label: "Location", value: location ? location.text : "", placeholder: "An address or a place", optional: true, maxLength: LIMITS.location });
    field.input.autocomplete = "off";
    const link = maps ? el("a", "mapsLink", "Open In Maps") : null;
    const showLink = () => {
      if (!link) return;
      link.hidden = !field.value();
      if (field.value()) pointToMaps(link, field.value());
    };
    if (link) {
      field.input.after(link);
      field.input.addEventListener("input", showLink);
      showLink();
    }
    return { el: field.el, value: () => (field.value() ? { text: field.value() } : null), set: (text) => { field.input.value = text; showLink(); } };
  }

  // A link that opens a place in the device's maps app: Apple Maps on an iPhone, iPad, or Mac; on Android the phone's own
  // (a geo: link, which asks which app when there's more than one); and on any other computer, which has none, Google Maps
  // in a new tab. Only a link: the place's words go to the maps app or site when it's tapped, never from the site itself.
  function mapsLink(place) {
    return pointToMaps(BudgetUI.noTranslate(el("a", "mapsLink", place)), place);
  }

  // Point a link (mapsLink's, or Open In Maps under a Location box) at a place
  function pointToMaps(link, place) {
    const query = encodeURIComponent(place);
    const agent = navigator.userAgent;
    const appleMobile = /iPhone|iPad|iPod/.test(agent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (/Android/i.test(agent)) link.href = `geo:0,0?q=${query}`;
    else link.href = appleMobile || /Macintosh/.test(agent) ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
    // (A phone's opens its maps app; a computer's in a new tab, keeping this one)
    if (link.href.startsWith("https:") && !appleMobile) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    link.setAttribute("aria-label", link.textContent === place ? `${place}, open in maps` : `Open In Maps, ${place}`);
    return link;
  }

  // Alerts: push notifications some minutes, days, weeks, or months before the entry starts, or after it starts (while it's
  // on), as many as wanted, each one an alarm if its Alarm switch is on (it stays on the screen until it's dismissed,
  // vibrates where the device allows, and rings while a Prismal page is open: sw.js and Sounds.js). value(): [{ count,
  // unit, after (only when on), alarm (only when on) }], or null when a number can't be read.
  function alertsField(alerts) {
    const rows = el("div", "alertRows");
    const addRow = (alert) => {
      const row = el("div", "alertRow");
      const timing = el("div", "frequencyRow alertTiming");
      const count = el("input", "frequencyCount");
      count.type = "text";
      count.inputMode = "numeric";
      count.maxLength = String(LIMITS.frequencyCount).length;
      count.value = String(alert.count);
      count.setAttribute("aria-label", "How long");
      const unit = el("select", "selectInput frequencyUnit");
      for (const option of ALERT_UNITS) unit.appendChild(new Option(option.label, option.value));
      unit.value = alert.unit;
      unit.setAttribute("aria-label", "Minutes, days, weeks, or months");
      const when = el("select", "selectInput alertWhen");
      when.append(new Option("before it starts", "before"), new Option("after it starts", "after"));
      when.value = alert.after ? "after" : "before";
      when.setAttribute("aria-label", "Before or after it starts");
      const remove = el("button", "panelClose termRemove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove alert");
      remove.addEventListener("click", () => row.remove());
      timing.append(count, unit, when, remove);
      const alarm = BudgetUI.checkboxField({ label: "Alarm", checked: !!alert.alarm });
      alarm.el.classList.add("alertAlarm");
      alarm.input.classList.add("alertAlarmSwitch");
      row.append(timing, alarm.el);
      rows.append(row);
    };
    alerts.forEach(addRow);
    const add = button("+ Add Alert", "termAdd", () => {
      if (rows.childElementCount >= MAX_ALERTS) return toast(`An entry can have up to ${MAX_ALERTS} alerts.`, true);
      addRow({ count: 15, unit: "minutes" });
      Limits.near("alerts", rows.childElementCount);
    });
    const box = el("div", "alertBox");
    box.append(rows, add);
    return {
      // (A shard's alerts, in place of the ones there)
      set(list) {
        rows.replaceChildren();
        list.forEach(addRow);
      },
      el: BudgetUI.field("Alerts", box, { optional: true, hint: "Push notifications before it starts, or after it starts (while it's on), on your devices with notifications on (Settings turns them on). Alarm: it stays on the screen until you dismiss it, vibrates where the phone allows, and rings a loud chime while Prismal is open. A phone's own alert sound can't be changed by a website, so a locked phone gives its usual notification sound." }),
      value() {
        const list = [];
        for (const row of rows.children) {
          const count = Number(row.querySelector("input").value.trim() || "0");
          if (!Number.isInteger(count) || count < 0 || count > LIMITS.frequencyCount) return null;
          const after = row.querySelector(".alertWhen").value === "after" && count > 0;
          const alarm = row.querySelector(".alertAlarmSwitch").checked;
          list.push({ count, unit: row.querySelector(".frequencyUnit").value, ...(after ? { after: true } : {}), ...(alarm ? { alarm: true } : {}) });
        }
        return list;
      }
    };
  }

  // Everyone the account has shared a budget with, or had one shared from, for the sharing list (from Budgets.js)
  async function knownPeople() {
    if (!window.Budgets || store.quick) return [];
    const listed = await window.Budgets.list();
    const me = read("prismal_username") || "";
    const names = new Set();
    for (const budget of listed ? listed.budgets : []) {
      if (!budget.owned && budget.owner) names.add(budget.owner);
      for (const person of budget.people || []) if (person.name && (budget.owned ? person.joined : true)) names.add(person.name);
    }
    names.delete(me);
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  // Sharing: the accounts an entry is shared with (each with Remove), and a box for another's username or email, with
  // the people the account shares budgets with in a list to pick from. For an entry that's saved already, each change
  // happens at once; a new entry's invitations go out once it's saved (pending()).
  function shareField(event) {
    const saved = !!(event && event.id);
    const pending = [];
    const people = el("ul", "budgetList budgetPeople");
    const typed = el("input", "textInput");
    typed.type = "text";
    typed.maxLength = LIMITS.email;
    typed.placeholder = "Their username or email";
    typed.autocomplete = "off";
    typed.spellcheck = false;
    typed.setAttribute("autocapitalize", "none");
    typed.setAttribute("aria-label", "Username or email to share with");
    const known = el("select", "selectInput");
    known.setAttribute("aria-label", "Someone you share a budget with");
    known.hidden = true;
    knownPeople().then(names => {
      if (names.length === 0) return;
      known.append(new Option("Someone you share a budget with...", ""), ...names.map(name => new Option(name, name)));
      known.hidden = false;
    });
    known.addEventListener("change", () => {
      if (known.value) typed.value = known.value;
      known.value = "";
    });
    const error = el("p", "panelError");
    error.hidden = true;
    const say = (message) => {
      error.textContent = message || "";
      error.hidden = !message;
    };
    const show = () => {
      const now = saved && data ? data.events.find(item => item.id === event.id) : null;
      const list = saved ? (now ? now.people || [] : []) : pending.map(name => ({ name, joined: false, pending: true }));
      people.replaceChildren(...list.map(person => {
        const item = el("li", "budgetItem");
        const about = el("div", "budgetOpen");
        const name = el("span", "budgetName", person.name);
        name.translate = false;
        about.append(name, el("span", "budgetDetail", person.pending ? "Invited once it's saved" : person.joined ? "Joined" : "Invited, hasn't joined yet"));
        item.append(about, button("Remove", "danger budgetShare", async () => {
          if (person.pending) {
            pending.splice(pending.indexOf(person.name), 1);
            return show();
          }
          const result = await change("unshare", { event: event.id, person: person.id });
          if (!result.ok) say(problem(result, "That didn't work. Please try again."));
          show();
        }, `Stop sharing with ${person.name}`));
        return item;
      }));
      people.hidden = people.childElementCount === 0;
    };
    const invite = button("Share", "", async () => {
      say("");
      const who = typed.value.replace(/\s+/g, " ").trim();
      if (!who) return say("Type their username or email.");
      if (!saved) {
        if (!pending.includes(who)) pending.push(who);
        typed.value = "";
        return show();
      }
      invite.disabled = true;
      const result = await change("share", { event: event.id, to: who });
      invite.disabled = false;
      if (!result.ok) return say(problem(result, "Couldn't share it. Please try again."));
      typed.value = "";
      show();
    });
    const row = el("div", "shareRow");
    row.append(typed, invite);
    const box = el("div", "shareBox");
    box.append(known, row, error, people);
    show();
    return {
      el: BudgetUI.field("Share with", box, { optional: true, hint: "They see it on their calendar once they join it, and get its alerts. Only you can change it." }),
      pending: () => [...pending]
    };
  }

  // The form's fields for a calendar entry. event: the one being changed (null for a new one); day: the day of it that
  // was tapped (a repeating one's), or the day a new one starts. read(): { event, fractal } as the API takes them, or
  // { error }. noteEl goes under the form's buttons, like a budget entry's note. noRepeat: Repeat and its parts don't show
  // (Home's windows: how an entry repeats is changed on the Recurring Entries page, see Go To Recurring).
  function eventFields({ event = null, day = null, title = "", repeat = false, noRepeat = false } = {}) {
    // (Only the fractals it can add to: not one shared with it, or a budget's, that it can only look at)
    const fractals = data ? inOrder(data.fractals.filter(fractal => fractal.canChange !== false)) : [];
    const startDay = day || (event ? event.start : formatToYMD(today));
    const span = event ? daysBetween(event.start, event.end) : 0;
    const now = new Date();
    const nextHour = startDay === formatToYMD(createSafeMidnight(now)) ? Math.min(23, now.getHours() + 1) * 60 : 9 * 60;

    const titleField = BudgetUI.textField({ label: "Title", value: event ? event.title : title, placeholder: "Like Dentist or Lunch with Sam", maxLength: MAX_TITLE });
    const fractalField = BudgetUI.selectField({
      label: "Calendar Fractal",
      options: fractals.map(fractal => ({ value: fractal.id, label: fractal.name })),
      // (A new one starts in the default fractal, or without one, the first one showing)
      value: event && fractals.some(fractal => fractal.id === event.fractal) ? event.fractal : (fractals.find(fractal => fractal.isDefault) || fractals.find(fractal => isShown(fractal.id)) || fractals[0] || { id: "" }).id
    });
    const allDay = BudgetUI.checkboxField({ label: "All day", checked: event ? event.allDay : false });
    const starts = BudgetUI.dateField({ label: "Starts", date: dayOf(startDay), hint: " " });
    const startTime = timeBox(event && !event.allDay ? event.startTime : clock(nextHour), "Start time");
    starts.el.querySelector(".dateRow").append(startTime);
    const ends = BudgetUI.dateField({ label: "Ends", date: dayOf(plusDays(startDay, span)), hint: " " });
    const endTime = timeBox(event && !event.allDay ? event.endTime : clock(Math.min(nextHour + 60, DAY_MINUTES - 5)), "End time");
    ends.el.querySelector(".dateRow").append(endTime);
    for (const field of [starts, ends]) field.el.querySelector(".panelHint")?.remove();

    const travel = BudgetUI.selectField({
      label: "Travel time",
      options: TRAVEL_CHOICES.map(minutes => ({ value: minutes, label: minutes === 0 ? "None" : minutes < 60 ? `${minutes} minutes` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}` })),
      value: event && TRAVEL_CHOICES.includes(event.travel) ? event.travel : 0,
      hint: `Shows dimmer above its time on ${OPENED_DAY}.`
    });
    const location = locationField(event ? event.location : null, { maps: true });

    const repeats = BudgetUI.checkboxField({ label: "Repeat", checked: event ? !!event.repeat : repeat });
    const count = el("input", "frequencyCount");
    count.type = "text";
    count.inputMode = "numeric";
    count.maxLength = String(LIMITS.frequencyCount).length;
    count.value = String(event && event.repeat ? event.repeat.count : 1);
    count.setAttribute("aria-label", "How many days, weeks, or months");
    const unit = el("select", "selectInput frequencyUnit");
    for (const option of REPEAT_UNITS) unit.appendChild(new Option(option.label, option.value));
    unit.value = event && event.repeat ? event.repeat.unit : "weeks";
    unit.setAttribute("aria-label", "Days, weeks, or months");
    const every = el("div", "frequencyRow");
    every.append(el("span", "frequencyEvery", "Every"), count, unit);
    const everyField = BudgetUI.field("Frequency", every, { hint: "Like every 2 weeks, every month, or every 12 months for once a year." });
    const until = BudgetUI.dateField({ label: "End repeat", date: event && event.until ? dayOf(event.until) : null, optional: true, hint: "The last day it can land on. Blank: it keeps repeating." });
    const repeatBox = el("div", "repeatBox");
    repeatBox.append(everyField, until.el);

    const share = store.quick || (event && !event.owned) ? null : shareField(event);
    const alerts = alertsField(event ? event.alerts || [] : []);
    const notes = BudgetUI.noteField({ note: event ? event.notes || "" : "", maxLength: MAX_NOTES });

    const showParts = () => {
      startTime.hidden = endTime.hidden = allDay.input.checked;
      travel.el.hidden = allDay.input.checked;
      repeatBox.hidden = noRepeat || !repeats.input.checked;
    };
    repeats.el.hidden = noRepeat;
    allDay.input.addEventListener("change", showParts);
    repeats.input.addEventListener("change", showParts);
    // A start moved past the end takes the end with it
    starts.input.addEventListener("input", () => {
      const from = starts.value();
      const to = ends.value();
      if (from && (!to || to < from)) ends.input.value = showDate(from);
    });
    showParts();

    return {
      els: [titleField.el, fractalField.el, allDay.el, starts.el, ends.el, travel.el, location.el, repeats.el, repeatBox, ...(share ? [share.el] : []), alerts.el],
      endsEl: ends.el,
      repeatEls: [repeats.el, repeatBox], // (Repeat, and its Frequency and End repeat)
      noteEl: notes.el,
      titleInput: titleField.input,
      // What's typed so far, for another kind of New Entry: { title, date (a Date, or null) }
      typed: () => ({ title: titleField.value(), date: starts.value() || null }),
      pendingShares: () => (share ? share.pending() : []),
      // A shard's keeps, put in (the rest stays as it is): its times go on the day it starts, and one that ends before it
      // starts ends the next day
      fill(shard) {
        if (shard.title) titleField.input.value = shard.title;
        if (shard.fractal && fractals.some(fractal => fractal.id === shard.fractal)) fractalField.input.value = String(shard.fractal);
        if (shard.allDay) allDay.input.checked = true;
        if (shard.startTime) {
          allDay.input.checked = false;
          startTime.value = shard.startTime;
          endTime.value = shard.endTime;
          const from = starts.value() || dayOf(startDay);
          ends.input.value = showDate(shard.endTime < shard.startTime ? addDays(from, 1) : from);
          travel.input.value = String(TRAVEL_CHOICES.includes(shard.travel) ? shard.travel : 0);
        }
        if (shard.location) location.set(shard.location.text);
        if (shard.alerts) alerts.set(shard.alerts);
        showParts();
      },
      // A shard from what the form has now (New Entry's Add Shard): its title, its fractal, All day or its times (with
      // travel time), its location, and its alerts, never its day. { shard } or { error }.
      shardFrom() {
        const whole = allDay.input.checked;
        const start = startTime.value.slice(0, 5);
        const end = endTime.value.slice(0, 5);
        const timed = !whole && /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && start !== end;
        const list = alerts.value();
        if (!list) return { error: `Each alert is 0 to ${LIMITS.frequencyCount} minutes, days, weeks, or months before or after it starts.` };
        const place = location.value();
        const made = {
          title: titleField.value(), fractal: Number(fractalField.value()) || null,
          ...(whole ? { allDay: true } : {}),
          ...(timed ? { startTime: start, endTime: end, ...(Number(travel.value()) ? { travel: Number(travel.value()) } : {}) } : {}),
          ...(place ? { location: place } : {}), ...(list.length > 0 ? { alerts: list } : {})
        };
        return { shard: made };
      },
      read() {
        const from = starts.value();
        const to = ends.value();
        if (!titleField.value()) return { error: "Give the entry a title." };
        if (!from || !to) return { error: "Pick the day it starts and the day it ends." };
        const whole = allDay.input.checked;
        if (!whole && (!/^\d{2}:\d{2}/.test(startTime.value) || !/^\d{2}:\d{2}/.test(endTime.value))) return { error: "Pick the time it starts and the time it ends." };
        const start = formatToYMD(from);
        const end = formatToYMD(to);
        if (end < start || (!whole && end === start && endTime.value.slice(0, 5) <= startTime.value.slice(0, 5))) return { error: "It has to end after it starts." };
        let repeat = null;
        let last = null;
        if (repeats.input.checked) {
          const number = Number(count.value.trim());
          if (!Number.isInteger(number) || number < 1 || number > LIMITS.frequencyCount) return { error: `Pick how often it repeats: every 1 to ${LIMITS.frequencyCount} days, weeks, or months.` };
          repeat = { count: number, unit: unit.value };
          const stop = until.value();
          if (stop === undefined) return { error: "End repeat isn't a date. Clear it, or pick a day." };
          if (stop && formatToYMD(stop) < start) return { error: "It can stop repeating on its first day or any day after." };
          last = stop ? formatToYMD(stop) : null;
        }
        const alertList = alerts.value();
        if (!alertList) return { error: `Each alert is 0 to ${LIMITS.frequencyCount} minutes, days, weeks, or months before or after it starts.` };
        const fractal = Number(fractalField.value());
        if (!fractal) return { error: "Pick a calendar fractal for it." };
        return {
          fractal,
          event: {
            title: titleField.value(), allDay: whole, start, startTime: whole ? null : startTime.value.slice(0, 5), end, endTime: whole ? null : endTime.value.slice(0, 5),
            // (One being changed keeps its own time zone, whose times the form shows; a new one is this device's)
            zone: (event && event.zone) || timeZone(), location: location.value(), travel: whole ? 0 : Number(travel.value()), repeat, until: last,
            skip: repeat && event && event.repeat ? event.skip || [] : [], ...(repeat && event && event.repeat && event.own ? { own: event.own } : {}),
            alerts: alertList, notes: notes.value().trim()
          }
        };
      }
    };
  }

  // Save a new entry, or a changed one (id), then send a new one's invitations, noting the change for Undo (UNDO, below).
  // sharesFrom: see store.save. Resolves to { ok, message }.
  async function saveEvent(id, fractal, event, invites = [], sharesFrom = null) {
    const before = id ? entryNow(id) : null;
    const result = await store.save(id, fractal, event, sharesFrom);
    if (!result.ok || !result.data) return { ok: false, message: problem(result, "Couldn't save it. Please try again.") };
    if (Array.isArray(result.data.fractals)) took(result.data);
    if (result.data.error) return { ok: false, message: result.data.error };
    noteChange(result.data.saved, before, entryNow(result.data.saved), sharesFrom, result.data.passed);
    const problems = [];
    for (const who of invites) {
      const shared = await change("share", { event: result.data.saved, to: who });
      if (!shared.ok) problems.push(`${who}: ${problem(shared, "couldn't be invited")}`);
    }
    if (problems.length > 0) toast(`Saved, but ${problems.join(" ")}`, true);
    return { ok: true, id: result.data.saved };
  }

  // The long buttons across the top of New Entry: a budget entry (not on the Quick Calendar page, which has no budget), a
  // calendar entry, or a meal (where Kitchen UI.js is: Home and the Quick Calendar page)
  function kindSwitch(kind, onPick) {
    const kinds = [
      ...(store.quick ? [] : [{ key: "budget", label: "Budget Entry" }]),
      { key: "calendar", label: "Calendar Entry" },
      ...(window.KitchenUI ? [{ key: "meal", label: "Meal" }] : [])
    ];
    const picker = BudgetUI.segmented(kinds, kind, onPick);
    picker.el.classList.add("entryKind");
    picker.el.classList.toggle("threeKinds", kinds.length === 3);
    picker.el.setAttribute("aria-label", "What kind of entry");
    return picker.el;
  }

  // New Entry as a calendar entry (date: the day it starts; title: what was typed in the other kind's form; repeat: it
  // starts with Repeat on, from the Recurring page; draft: an entry as a form had it, to start from, Add To Recurring's;
  // days: More Start Days the other kind's form had). Its other buttons go to those forms. Off the Recurring page (and the
  // Quick Calendar page, which has none), it has no Repeat: Add To Recurring takes what's typed to a new entry there
  // instead, ready to save. With the calendar on the page, More Start Days adds it on other days too, each as long as it
  // is (its start and end moved by the same days), all in one step for Undo.
  function openNewEvent(origin, { date = today, title = "", repeat = false, shard = null, draft = null, days = [] } = {}) {
    const toRecurring = !repeat && !store.quick && window.PAGE !== "recurring";
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: "New Entry",
      help: "calendarEntry",
      build(form, panel) {
        panel.panel.classList.add("eventPanel");
        const fields = draft
          ? eventFields({ event: { ...draft, owned: true, repeat: draft.repeat || { count: 1, unit: "weeks" } }, day: draft.start })
          : eventFields({ day: formatToYMD(date), title, repeat, noRepeat: toRecurring });
        if (shard) fields.fill(shard);
        const more = draft ? null : BudgetUI.moreDaysField({ first: () => fields.typed().date || date });
        if (more) for (const day of days) more.days.set(day.getTime(), day);
        if (more) more.changed();
        const els = [...fields.els];
        if (more) els.splice(els.indexOf(fields.endsEl) + 1, 0, more.el);
        const switchable = !store.quick || window.KitchenUI;
        const kinds = switchable && window.PAGE !== "recurring" ? [kindSwitch("calendar", (kind) => {
          const typed = fields.typed();
          const moreDays = more ? more.value() : [];
          if (kind === "budget") BudgetUI.openNewEntry(origin, { date: typed.date || date, kind: "budget", days: moreDays });
          if (kind === "meal") window.KitchenUI.openNewMeal(origin, { date: typed.date || date, title: typed.title, days: moreDays });
        })] : [];
        form.append(...kinds, BudgetUI.presetButton("Shards", (button) => pickShard(button, fields)), ...els, BudgetUI.buttonRow([
          { label: "Add Entry", kind: "primary", type: "submit" },
          ...(toRecurring ? [{ label: "Add To Recurring", onClick: () => {
            const { event, fractal, error } = fields.read();
            if (error) return panel.setError(error);
            panel.close();
            BudgetUI.goToRecurring({ kind: "event", draft: { ...event, fractal } });
          } }] : []),
          { label: "Cancel", onClick: () => panel.close() }
        ]), fields.noteEl);
        form.addEventListener("submit", async (submitted) => {
          submitted.preventDefault();
          panel.setError("");
          const { event, fractal, error } = fields.read();
          if (error) return panel.setError(error);
          const moreDays = more ? more.value() : [];
          if (moreDays.length > 0 && event.repeat) return panel.setError("A repeating entry can't go on more start days. Turn Repeat off, or take the days off.");
          panel.setBusy(true);
          const label = moreDays.length > 0 ? `added ${event.title} on ${moreDays.length + 1} days to your calendar` : `added ${event.title} on ${showDay(dayOf(event.start))} to your calendar`;
          const result = await undoable(label, async () => {
            const first = await saveEvent(null, fractal, event, fields.pendingShares());
            if (!first.ok) return first;
            // (Each other day: the same entry, as long as it is, from that day. One that can't be saved stops the rest, and
            // the ones added stay, in the same step for Undo)
            let added = 1;
            for (const day of moreDays) {
              const start = formatToYMD(day);
              const made = await saveEvent(null, fractal, { ...event, start, end: plusDays(start, daysBetween(event.start, event.end)) }, fields.pendingShares());
              if (!made.ok) return { ...first, problem: `Added ${event.title} on ${added} of the ${moreDays.length + 1} days, then: ${made.message}` };
              added++;
            }
            return first;
          });
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message);
          panel.close();
          const on = moreDays.length > 0 ? ` on ${moreDays.length + 1} days` : "";
          if (result.problem) toast(result.problem, true);
          else toast(quickOnlyShows() ? `Added ${event.title}${on}. ${on ? "They join" : "It joins"} your calendar the next time Prismal Planning opens.` : `Added ${event.title}${on} to your calendar.`);
        });
      }
    });
  }

  // An entry as the API stores it (without what the list adds to it: its id, fractal, and who it's shared with)
  function storedOf(event) {
    const stored = { ...event };
    for (const added of ["id", "fractal", "owned", "owner", "people", "waiting", "ownDay", "archived"]) delete stored[added];
    return stored;
  }

  // The repeating entry a day's view is of (an entry as it is, for any other)
  const seriesOf = (event) => (event.ownDay && data && data.events.find(item => item.id === event.id)) || event;

  // A day's own data, from an entry as a form has it: what a day changed by itself keeps (its alerts are the entry's)
  const ownOf = (shown) => ({ title: shown.title, allDay: shown.allDay, start: shown.start, startTime: shown.startTime, end: shown.end, endTime: shown.endTime, location: shown.location, travel: shown.travel, notes: shown.notes });

  // A repeating entry's days of their own, moved by as many days as the whole entry (Every time's Move)
  const shiftOwn = (own, moved) => Object.fromEntries(Object.entries(own).map(([day, kept]) => [plusDays(day, moved), kept]));

  // A repeating entry's day changed by itself (Just this day): it's kept in the entry (own: the API's readOwn), under the
  // day it would have landed (one repeating entry, each changed day's data kept in it, and a change to every time
  // leaving those days as they are). kept: { deleted: true }, { moved: day } (an entry of its own in
  // another fractal now), or the day's own title, times, and so on (ownOf). day: the day tapped (a day's view knows the
  // day it would have landed). Resolves to { ok, message }.
  function saveOwnDay(event, day, kept) {
    const series = seriesOf(event);
    const at = event.ownDay || day;
    return saveEvent(series.id, series.fractal, { ...storedOf(series), own: { ...(series.own || {}), [at]: kept } });
  }

  // A repeating entry's Negate: that day is kept in it as deleted, and says so on its day ("Negated •")
  function negateDay(event, day) {
    return undoable(`negated ${event.title} on ${showDay(dayOf(day))} on your calendar`, () => saveOwnDay(event, day, { deleted: true }));
  }

  // Its Restore: a day negated, moved, or changed by itself is like its others again (at: the day it would have landed). A
  // meal's is the kitchen's.
  function restoreDay(event, at) {
    if (event.meal) return window.Kitchen.restoreMealDay(event.meal, at);
    const series = seriesOf(event);
    const own = { ...(series.own || {}) };
    delete own[at];
    return undoable(`restored ${series.title} on ${showDay(dayOf(at))} on your calendar`, () => saveEvent(series.id, series.fractal, { ...storedOf(series), own }));
  }

  // The day a changed day of a repeating entry was moved from (the one it would have landed), or null when it's still on it
  const movedFrom = (event) => (event.ownDay && event.start !== event.ownDay ? event.ownDay : null);

  // What asks before a Negate, and before a Restore that takes something off (event: the day as it is)
  const negateQuestion = (title, day) => `Negate ${title} on ${showDate(dayOf(day))}? It stays on the other days it repeats on.`;
  function restoreQuestion(event) {
    const from = movedFrom(event);
    return from ? `Restore ${event.title} to ${showDate(dayOf(from))}? The one on ${showDate(dayOf(event.start))} comes off.`
      : `Restore ${event.title} on ${showDate(dayOf(event.ownDay))}? What was changed for that day goes.`;
  }

  // Restore a day of its own, after asking. work(change): how it's run (a window says it's busy). Whether it was.
  async function restoreOwn(event, question, work = (change) => change()) {
    if (question && !window.confirm(question)) return false;
    const result = await work(() => restoreDay(event, event.ownDay));
    if (!result.ok) {
      toast(result.message || "Couldn't restore it. Please try again.", true);
      return false;
    }
    toast(`Restored ${event.title} on ${showDate(dayOf(event.ownDay))}.`);
    return true;
  }

  // A repeating entry's day that was negated or moved, tapped where it would have landed (day): where it is now, however many
  // times it moved, with Restore, Move (from there), and Go To Recurring
  function openGoneDay(origin, event, day) {
    const kept = (event.own || {})[day];
    if (!kept) return null;
    // (moved: it went into another fractal, as an entry of its own there, which this one doesn't follow)
    const now = kept.deleted || kept.moved ? null : ownView(event, day);
    const view = now || { ...event, ownDay: day };
    return BudgetUI.openPanel({
      origin,
      size: "small",
      title: "Calendar Entry",
      help: event.meal ? "meal" : "calendarEntry",
      build(form, panel) {
        const where = kept.deleted ? `Negated: it isn't on ${showWeekdayDate(dayOf(day))}. It stays on the other days it repeats on.`
          : kept.moved ? `Moved from ${showWeekdayDate(dayOf(day))} to ${showWeekdayDate(dayOf(kept.moved))}, as an entry of its own.`
          : `Moved from ${showWeekdayDate(dayOf(day))} to ${showWeekdayDate(dayOf(kept.start))}.`;
        const after = kept.moved ? "Restore puts it back on its own day. The entry it was moved to stays, so delete that one if you don't need it."
          : `Restore puts it back on its own day${now ? `, and takes it off ${showDay(dayOf(kept.start))}` : ""}.`;
        form.append(BudgetUI.noTranslate(el("p", "panelText eventHeading", event.title)), el("p", "panelText goneWhere", where), el("p", "panelHint", after), BudgetUI.buttonRow([
          { label: "Restore", kind: "primary", onClick: async () => {
            const restored = await restoreOwn(view, now ? restoreQuestion(now) : "", async (change) => {
              panel.setBusy(true);
              const result = await change();
              panel.setBusy(false);
              return result;
            });
            if (restored) panel.close();
          } },
          ...(now ? [{ label: "Move", onClick: (clicked) => moveOneDay(clicked.currentTarget, now, now.start) }] : []),
          ...(store.quick ? [] : [{ label: "Go To Recurring", onClick: () => {
            panel.close();
            BudgetUI.goToRecurring(event.meal ? { kind: "meal", id: event.meal } : { kind: "event", id: event.id });
          } }]),
          { label: "Close", onClick: () => panel.close() }
        ]));
        const heading = form.querySelector(".eventHeading");
        heading.style.background = colorOf(event.fractal);
        heading.style.color = textOn(colorOf(event.fractal));
      }
    });
  }

  // Move for one day of a repeating entry (event: as it is on day): it goes to the day picked, at the same times, and its own
  // day says where it went
  function moveOneDay(origin, event, day) {
    const from = movedFrom(event);
    const span = daysBetween(event.start, event.end);
    BudgetUI.openMoveTo(origin, {
      date: dayOf(day),
      hint: `${event.title} repeats. Only ${showDay(dayOf(day))}'s moves to the day you pick, at the same times.${from ? ` ${showDay(dayOf(from))} is its own day: picking that puts it back there.` : ` To move every one, ${store.quick ? "use Edit and pick Every time" : "use Go To Recurring"}.`}`,
      move: (target) => {
        const to = formatToYMD(target);
        if (to === day) return Promise.resolve({ ok: true });
        if (event.meal) return window.Kitchen.moveMealDay(event.meal, { day, ownDay: event.ownDay || null, to });
        // (Back on its own day with nothing else about it changed, it's like the others again)
        const asKept = (entry) => JSON.stringify({ ...ownOf(entry), start: "", end: daysBetween(entry.start, entry.end) });
        if (to === from && asKept(event) === asKept(seriesOf(event))) return restoreDay(event, from);
        return undoable(`moved ${event.title} (just ${showDay(dayOf(day))}) to ${showDay(target)} on your calendar`, () => saveOwnDay(event, day, { ...ownOf(event), start: to, end: plusDays(to, span) }));
      }
    });
  }

  // A tapped entry's window. One shared with the account (or, on the Quick Calendar page with Full Editing off, one
  // already on the calendar) only shows; the account's own can be changed or deleted. A repeating one's change or
  // Delete is for the tapped day, and Go To Recurring opens it on the Recurring Entries page, where it's changed every
  // time (every: opened there; on the Quick Calendar page, which has no Recurring page, it still asks Just this day or
  // Every time). It says it opened ("entry:opened"), so Home can give it ‹ and › to the entries around it. A meal opens
  // the meal's own window (Kitchen UI.js).
  function openEvent(origin, event, day = event.start, { every = false } = {}) {
    // (Shown here at this device's times, from Search or a window's ‹ and ›: it opens as it's kept, on its own zone's day,
    // like a tapped one, so its form never takes the times here for its own)
    if (event.shownFrom) {
      day = event.zoneDay;
      event = keptEvent(event.id, event.ownDay) || event;
    }
    if (event.meal && window.KitchenUI && window.Kitchen) {
      const meal = window.Kitchen.data().meals.find(item => item.id === event.meal);
      return meal ? window.KitchenUI.openMeal(origin, { meal, day: every ? null : day, ownDay: every ? null : event.ownDay || null }) : null;
    }
    // (A linked fractal's entry only shows, too: it comes from another calendar. So does a meal on a page without its window)
    const locked = !event.owned || !!event.linked || !!event.meal || (quickOnlyShows() && !event.waiting);
    const panelApi = BudgetUI.openPanel({
      origin,
      size: "large",
      title: "Calendar Entry",
      help: "calendarEntry",
      build(form, panel) {
        panel.panel.classList.add("eventPanel");
        const fractal = data.fractals.find(item => item.id === event.fractal);
        const heading = BudgetUI.noTranslate(el("p", "panelText eventHeading", event.title));
        heading.style.background = colorOf(event.fractal);
        heading.style.color = textOn(colorOf(event.fractal));
        form.append(heading);
        if (locked) {
          const lines = [whenWords(event, day), zoneWords(event, day), repeatWords(event), event.location ? event.location.text : "", event.meal ? "Meals" : event.linked ? event.linked : event.owner ? `Shared by ${event.owner}` : (fractal ? fractal.name : "")];
          for (const line of lines.filter(Boolean)) {
            const text = BudgetUI.noTranslate(el("p", "panelText"));
            // (Its location a link to the device's maps app)
            text.append(event.location && line === event.location.text ? mapsLink(line) : line);
            form.append(text);
          }
          if (event.notes) form.append(BudgetUI.noTranslate(el("p", "panelText eventNotes", event.notes)));
          if (quickOnlyShows()) form.append(el("p", "panelHint", "Sign in to Prismal Planning to change it, or turn on Full Editing for Quick Calendar icons in Settings."));
          // (A calendar it can see but not change: shared with it, or a budget's, without Can Edit)
          else if (fractal && fractal.canChange === false) form.append(el("p", "panelHint", "You can see this calendar, but not change it. Ask its owner to turn on Can Edit for you."));
          if (event.meal) form.append(el("p", "panelHint", "It's a meal: change it on Home, or on the Recurring Entries page when it repeats."));
          else if (event.holiday) form.append(el("p", "panelHint", "It's one of the Holidays fractal's, so it can't be changed or taken out."));
          else if (event.linked) form.append(el("p", "panelHint", "It comes from a linked calendar, so it can't be changed here. Change it in that calendar, and it changes here the next time that's read (at most 15 minutes later)."));
          form.append(BudgetUI.buttonRow([
            ...(event.owned || event.linked || store.quick ? [] : [{ label: "Remove From My Calendar", kind: "danger", onClick: async () => {
              if (!window.confirm(`Take ${event.title} off your calendar? ${event.owner} can share it with you again.`)) return;
              panel.setBusy(true);
              const result = await change("decline", { event: event.id });
              panel.setBusy(false);
              if (!result.ok) return panel.setError(problem(result, "That didn't work. Please try again."));
              panel.close();
            } }]),
            { label: "Close", onClick: () => panel.close() }
          ]));
          return;
        }

        const repeating = !!event.repeat;
        const toRecurring = repeating && !every && !store.quick;
        const fields = eventFields({ event, day, noRepeat: toRecurring });
        fields.titleInput.dataset.skipFocus = "1";
        // (Its times are in another time zone than this device's: the form shows them as they are there)
        const zoneNote = zoneWords(event, day);
        if (zoneNote) form.append(el("p", "panelHint eventZoneNote", zoneNote));
        // (On the Quick Calendar page: Just this day to start, so a change or Delete only reaches the other days when that's
        // picked, and changing how it repeats picks Every time by itself. Elsewhere it's Just this day on Home, and Every
        // time on the Recurring page.)
        const scope = BudgetUI.segmented([{ key: "one", label: "Just this day" }, { key: "all", label: "Every time" }], every ? "all" : "one");
        const scopeField = BudgetUI.field("Change or delete", scope.el, { hint: `It repeats (${repeatWords(event).toLowerCase()}). Just this day leaves the rest as they are; changing how it repeats changes every time.` });
        scopeField.hidden = !(repeating && store.quick && !every);
        const recurringNote = el("p", "panelHint", `It repeats (${repeatWords(event).toLowerCase()}). A change here is for ${showDate(dayOf(day))} only. To change every time, tap Go To Recurring.`);
        recurringNote.hidden = !toRecurring;
        if (repeating) {
          for (const part of fields.repeatEls) {
            for (const type of ["input", "change"]) part.addEventListener(type, () => { scope.set("all"); nameOff(); });
          }
        }
        form.append(...fields.els, scopeField, recurringNote, BudgetUI.buttonRow([
          { label: "Save", kind: "primary", type: "submit" },
          ...(toRecurring ? [{ label: "Go To Recurring", onClick: () => {
            panel.close();
            BudgetUI.goToRecurring({ kind: "event", id: seriesOf(event).id });
          } }] : []),
          // (Just this day: Negate, since it still repeats, or Restore for one that was moved, see negates. One changed on its
          // own day has both.)
          ...(event.ownDay && !movedFrom(event) ? [{ label: "Restore", onClick: () => restoreHere() }] : []),
          { label: "Delete", kind: "danger", onClick: async () => {
            const one = repeating && scope.value() === "one";
            if (one && movedFrom(event)) return restoreHere();
            if (!window.confirm(one ? negateQuestion(event.title, day) : `Delete ${event.title}${repeating ? ", every time it repeats" : ""}?${store.quick ? " This can't be undone." : ""}`)) return;
            panel.setBusy(true);
            const deleted = one ? await negateDay(event, day) : await undoable(`deleted ${event.title} from your calendar`, async () => {
              const result = await removeEvent(event.id);
              return result.ok && result.data && !result.data.error ? { ok: true } : { ok: false, message: (result.data && result.data.error) || problem(result, "Couldn't delete it. Please try again.") };
            });
            panel.setBusy(false);
            if (!deleted.ok) return panel.setError(deleted.message || `Couldn't ${one ? "negate" : "delete"} it. Please try again.`);
            panel.close();
            toast(one ? `Negated ${event.title} on ${showDate(dayOf(day))}.` : `Deleted ${event.title}.`);
          } },
          { label: "Copy", onClick: (clicked) => copyEvent(clicked.currentTarget) },
          { label: "Cancel", onClick: () => panel.close() }
        ]), fields.noteEl);

        // What the button that takes it off says: Delete for the whole entry, and for just one of its days, Negate or Restore
        const offButton = [...form.querySelectorAll(".panelButtons .budgetButton.danger")].find(button => button.textContent === "Delete");
        function nameOff() {
          const one = repeating && scope.value() === "one";
          offButton.textContent = !one ? "Delete" : movedFrom(event) ? "Restore" : "Negate";
          offButton.classList.toggle("danger", !(one && movedFrom(event)));
        }
        scope.el.addEventListener("click", nameOff);
        nameOff();

        async function restoreHere() {
          const restored = await restoreOwn(event, restoreQuestion(event), async (change) => {
            panel.setBusy(true);
            const result = await change();
            panel.setBusy(false);
            return result;
          });
          if (restored) panel.close();
        }

        // Copy: the entry as the form has it now goes on another day too, once (it doesn't repeat), at the same times and
        // for as many days, in the fractal picked, with its alerts (not who it's shared with)
        function copyEvent(button) {
          BudgetUI.openCopyTo(button, {
            hint: `A copy of ${event.title}, as this window has it now, goes on the day you pick: at the same times, once (it doesn't repeat), with its alerts. It's a copy: changing one later doesn't change the other.`,
            copy: async (target) => {
              const { event: shown, fractal: picked, error } = fields.read();
              if (error) return { ok: false, message: error };
              const start = formatToYMD(target);
              return undoable(`copied ${shown.title} to ${showDay(target)} on your calendar`, () => saveEvent(null, picked, { ...shown, start, end: plusDays(start, daysBetween(shown.start, shown.end)), repeat: null, until: null, skip: [] }));
            }
          });
        }

        form.addEventListener("submit", async (submitted) => {
          submitted.preventDefault();
          panel.setError("");
          const { event: changed, fractal: picked, error } = fields.read();
          if (error) return panel.setError(error);
          panel.setBusy(true);
          const one = repeating && scope.value() === "one";
          const result = await undoable(one ? `changed ${event.title} (just ${showDay(dayOf(day))}) on your calendar` : `changed ${event.title} on your calendar`, async () => {
            const series = seriesOf(event);
            if (one) {
              // The day is kept in the repeating entry as the form has it. In another fractal, it goes on by itself there
              // (shared with the same people), and its day here says where it went.
              if (picked === series.fractal) return saveOwnDay(event, day, ownOf(changed));
              const left = await saveOwnDay(event, day, { moved: changed.start });
              return left.ok ? saveEvent(null, picked, { ...changed, repeat: null, until: null, skip: [] }, [], event.id) : left;
            }
            if (repeating && changed.repeat) {
              // The form shows the tapped day: the days it moved by move the whole entry (its first day, and the days
              // left out of it or of their own, which stay as they are)
              const moved = daysBetween(day, changed.start);
              const first = plusDays(series.start, moved);
              const skip = (series.skip || []).map(skipped => plusDays(skipped, moved));
              const own = series.own ? { own: shiftOwn(series.own, moved) } : {};
              return saveEvent(event.id, picked, { ...changed, start: first, end: plusDays(first, daysBetween(changed.start, changed.end)), skip, ...own });
            }
            // One that happens once (or stops repeating): it's on the days the form shows
            return saveEvent(event.id, picked, changed);
          });
          panel.setBusy(false);
          if (!result.ok) return panel.setError(result.message);
          panel.close();
          toast(`Saved ${changed.title}.`);
        });
      }
    });
    document.dispatchEvent(new CustomEvent("entry:opened", { detail: { panel: panelApi, kind: "event", id: event.id, day } }));
    return panelApi;
  }

  // A calendar entry held down or right-clicked (node: its line or block, see tapped; point: where): Edit (its window), Move,
  // Copy, and Delete, each the way its window does them, as Undo steps. A repeating one has Negate or Restore in Delete's
  // place, and those and its Move are for that day only (one that was negated or moved, tapped where it would have landed,
  // has Restore, and Move), and Go To Recurring opens it on the Recurring Entries page, to change every time (on the Quick Calendar page,
  // which has neither Undo nor that page, its Edit's Every time does). One that can't be changed here (shared with the
  // account, linked, a holiday, a meal, or on the Quick Calendar page one waiting or any with Full Editing off) just opens,
  // as a tap opens it. False when there's no entry to open.
  function quickMenu(node, point = null) {
    const found = tapped(node);
    if (!found) return false;
    const { event, day } = found;
    if (found.gone) {
      const kept = (event.own || {})[day];
      if (!kept) return false;
      const now = kept.deleted || kept.moved ? null : ownView(event, day);
      BudgetUI.quickMenu(node, [
        { label: "Restore", onClick: () => restoreOwn(now || { ...event, ownDay: day }, now ? restoreQuestion(now) : "") },
        ...(now ? [{ label: "Move", onClick: () => moveOneDay(node, now, now.start) }] : []),
        ...(store.quick ? [] : [{ label: "Go To Recurring", onClick: () => BudgetUI.goToRecurring(event.meal ? { kind: "meal", id: event.meal } : { kind: "event", id: event.id }) }])
      ], { label: `${event.title} on ${showDay(dayOf(day))}`, point });
      return true;
    }
    if (!event.owned || event.linked || event.meal || event.holiday || event.waiting || quickOnlyShows()) return openEvent(node, event, day);
    const repeating = !!event.repeat;
    const span = daysBetween(event.start, event.end);
    const when = showDay(dayOf(day));
    BudgetUI.quickMenu(node, [
      { label: "Edit", onClick: () => openEvent(node, event, day) },
      { label: "Move", onClick: () => {
        // (A repeating one: just this day's, see moveOneDay)
        if (repeating) return moveOneDay(node, event, day);
        BudgetUI.openMoveTo(node, {
          date: dayOf(day),
          hint: `${event.title} moves to the day you pick, at the same times.`,
          move: (target) => {
            const to = formatToYMD(target);
            if (to === day) return Promise.resolve({ ok: true });
            return undoable(`moved ${event.title} to ${showDay(target)} on your calendar`, () => {
              const first = plusDays(event.start, daysBetween(day, to));
              return saveEvent(event.id, event.fractal, { ...storedOf(event), start: first, end: plusDays(first, span) });
            });
          }
        });
      } },
      { label: "Copy", onClick: () => BudgetUI.openCopyTo(node, {
        hint: `A copy of ${event.title} goes on the day you pick: at the same times, once (it doesn't repeat), with its alerts. It's a copy: changing one later doesn't change the other.`,
        copy: (target) => {
          const start = formatToYMD(target);
          return undoable(`copied ${event.title} to ${showDay(target)} on your calendar`, () => saveEvent(null, event.fractal, { ...storedOf(event), start, end: plusDays(start, span), repeat: null, until: null, skip: [] }));
        }
      }) },
      ...(repeating && !store.quick ? [{ label: "Go To Recurring", onClick: () => BudgetUI.goToRecurring({ kind: "event", id: seriesOf(event).id }) }] : []),
      ...(event.ownDay ? [{ label: "Restore", onClick: () => restoreOwn(event, restoreQuestion(event)) }] : []),
      ...(movedFrom(event) ? [] : [{ label: repeating ? "Negate" : "Delete", danger: true, onClick: () => (repeating ? negateFromMenu(event, day) : deleteFromMenu(event)) }])
    ], { label: `${event.title} on ${when}`, point });
  }

  // A calendar entry's Delete from its quick menu, after asking (the Quick Calendar page has no Undo)
  async function deleteFromMenu(event) {
    if (!window.confirm(`Delete ${event.title}?${store.quick ? " This can't be undone." : ""}`)) return;
    const result = await undoable(`deleted ${event.title} from your calendar`, async () => {
      const removed = await removeEvent(event.id);
      return removed.ok && removed.data && !removed.data.error ? { ok: true } : { ok: false, message: (removed.data && removed.data.error) || problem(removed, "Couldn't delete it. Please try again.") };
    });
    if (!result.ok) return toast(result.message || "Couldn't delete it. Please try again.", true);
    toast(`Deleted ${event.title}.`);
  }

  // A repeating one's Negate there: just that day (deleting every time is on the Recurring Entries page, and on the Quick
  // Calendar page, Edit's Every time)
  async function negateFromMenu(event, day) {
    if (!window.confirm(negateQuestion(event.title, day))) return;
    const result = await negateDay(event, day);
    if (!result.ok) return toast(result.message || "Couldn't negate it. Please try again.", true);
    toast(`Negated ${event.title} on ${showDate(dayOf(day))}.`);
  }

  //#endregion

  // =====================================================================
  // #region UNDO (changes to calendar entries, as steps of Home's and the Kitchen tab's Undo)
  // =====================================================================
  // An entry added, changed, or deleted (a repeating entry's day changed or deleted by itself is two such changes, and a
  // Copy is one) is noted while the action is made, and becomes one step in the same list as the budget's (Process
  // Budget.js, UNDO + REDO): { label, calendar: [{ id, before, after, people, sharesFrom }] }, each side the entry as the
  // API keeps it, { fractal, event } (storedOf), read back once it's saved, or null (before: it was added; after: it was
  // deleted). A change to (or a delete of) a repeating entry saves its days that passed as entries of their own first, so
  // it never reaches them: the change keeps those entries' ids (passed), and the day the entry lands from after it (left),
  // so Undo takes them back with it. Undo puts each back, newest first, while each is still as the action left it (when
  // one changed since, it says so and lets the step go, like the budget's); Redo makes the action again. An entry back
  // after a delete, or added again by Redo, is a new one (its new id goes in the step), shared again with the people it
  // had, who are invited again. The Quick Calendar page records none (it has no Undo).

  let recording = null; // The changes being noted, while an action that can be undone is being made

  // An entry of the account's as it is now: { fractal, event, people (their names) }, or null when it isn't there
  function entryNow(id) {
    const found = data && (data.events.find(event => event.id === id && !event.waiting) || archived.get(id));
    return found ? { fractal: found.fractal, event: storedOf(found), people: (found.people || []).map(person => person.name).filter(Boolean) } : null;
  }

  // An entry's two versions compared as the API keeps them (the order of their keys doesn't count). A repeating entry's
  // from is the API's own (it moves on as the entry's passed days are saved, and every save of it sets it again, Undo's
  // too), so it isn't part of what a step changed: compared with it, Redo after an Undo would always say it changed.
  const sortedJson = (value) => JSON.stringify(value, (key, part) => (part && typeof part === "object" && !Array.isArray(part) ? Object.fromEntries(Object.keys(part).sort().map(name => [name, part[name]])) : part));
  const withoutFrom = ({ from, ...event }) => event;
  const sameEntry = (a, b) => (!a || !b ? !a && !b : sortedJson({ fractal: a.fractal, event: withoutFrom(a.event) }) === sortedJson({ fractal: b.fractal, event: withoutFrom(b.event) }));

  // Note one entry's change, once it's saved (before and after: entryNow's, or null; passed: the API's, the ids of the
  // entries its days that passed were saved as)
  function noteChange(id, before, after, sharesFrom = null, passed = null) {
    if (!recording) return;
    recording.push({ id, ...savedDays(passed, after), before: before && { fractal: before.fractal, event: before.event }, after: after && { fractal: after.fractal, event: after.event }, people: before ? before.people : [], ...(sharesFrom ? { sharesFrom } : {}) });
  }

  // What a noted change keeps of the days its entry saved (passed) and the day it lands from after it (left)
  const savedDays = (passed, after) => ({ passed: Array.isArray(passed) ? passed : [], left: (after && after.event.from) || null });

  // Delete an entry, noted for Undo. Resolves to the request's result.
  async function removeEvent(id) {
    const before = entryNow(id);
    const result = await store.remove(id);
    if (result.ok && result.data && !result.data.error) {
      if (Array.isArray(result.data.fractals)) took(result.data);
      noteChange(id, before, null, null, result.data.passed);
    }
    return result;
  }

  // Make an action that changes entries one Undo step, once it works (label: what it did, as Undo's button says it, like
  // "added Lunch on 12/01 to your calendar"). work resolves to { ok, ... }, which this resolves to.
  async function undoable(label, work) {
    if (store.quick || typeof rememberUndoStep !== "function") return work();
    const changes = [];
    recording = changes;
    let result = null;
    try {
      result = await work();
    } finally {
      recording = null;
      if (changes.length > 0 && result && result.ok) {
        rememberUndoStep({ label, calendar: changes });
        BudgetUI.renderUndoButtons();
      }
    }
    return result;
  }

  // Put one entry to a version: { fractal, event }, or null to delete it (made: it isn't there now, so it's added).
  // Resolves to { ok, id, message, and what it saved (savedDays) }.
  async function putEntry(item, version, made) {
    // (A repeating one put back as it was before its change or delete takes the days that saved back with it, and lands
    // from where it did then)
    const back = version && version === item.before && version.event.repeat ? { from: version.event.from || null, left: made ? null : item.left || null, days: item.passed || [] } : null;
    // (Undo of one that was added takes it back whole: takeBack)
    const result = !version ? await store.remove(item.id, { takeBack: !item.before }) : await store.save(made ? null : item.id, version.fractal, version.event, made && item.sharesFrom ? item.sharesFrom : null, back);
    if (!result.ok || !result.data || result.data.error) return { ok: false, message: (result.data && result.data.error) || problem(result, "Couldn't reach your calendar. Check your connection, then try again.") };
    if (Array.isArray(result.data.fractals)) took(result.data);
    const id = version && made ? result.data.saved : item.id;
    return { ok: true, id, ...savedDays(result.data.passed, version ? entryNow(id) : null) };
  }

  // Take a step of calendar changes back (undo) or forward again (redo). Resolves to { ok, message, stale (it can't be
  // taken anymore), step (as it is now: entries made again have new ids) }. When one change of several can't be saved,
  // the ones already taken go back, so the step stays whole.
  async function takeStep(step, direction) {
    const undoing = direction === "undo";
    await load(true);
    if (!data) return { ok: false, message: "Couldn't reach your calendar. Check your connection, then try again." };
    const changed = step.calendar.find(item => !sameEntry(entryNow(item.id), undoing ? item.after : item.before));
    if (changed) {
      const title = (changed.after || changed.before).event.title;
      return { ok: false, stale: true, message: `That (${step.label}) can't be ${undoing ? "undone" : "redone"} anymore, because ${title} changed since.` };
    }
    const now = step.calendar.map(item => ({ ...item }));
    const order = undoing ? [...now].reverse() : now;
    const taken = [];
    for (const item of order) {
      const to = undoing ? item.before : item.after;
      const from = undoing ? item.after : item.before;
      const done = await putEntry(item, to, !from);
      if (!done.ok) {
        // (Back as they were, newest first)
        for (const back of taken.reverse()) {
          const put = await putEntry(back, undoing ? back.after : back.before, !(undoing ? back.before : back.after));
          if (put.ok) Object.assign(back, { id: put.id, passed: put.passed, left: put.left });
        }
        return { ok: false, message: done.message };
      }
      Object.assign(item, { id: done.id, passed: done.passed, left: done.left });
      taken.push(item);
      // (Made again after a delete: shared with whoever it was then)
      if (to && !from) for (const name of item.people || []) await change("share", { event: item.id, to: name });
    }
    return { ok: true, step: { ...step, calendar: now } };
  }

  //#endregion

  // =====================================================================
  // #region ONE ENTRY AFTER ANOTHER (a window's ‹ and ›, and swiping it)
  // =====================================================================

  // An entry's window gets ‹ and › beside its × (in its corner, so they follow down it too), and a sideways swipe on it
  // does the same: onStep(-1) for the entry before, onStep(1) for the next. Typing in a box, or sliding inside something
  // that scrolls sideways (or across a page zoomed in with two fingers), isn't a swipe.
  function addSteps(panelApi, onStep) {
    const corner = panelApi.panel.querySelector(".panelCorner");
    if (!corner || corner.querySelector(".panelStep")) return;
    const close = corner.querySelector(".panelClose");
    for (const [step, mark, label] of [[-1, "‹", "The entry before"], [1, "›", "The next entry"]]) {
      const stepButton = el("button", "panelClose panelStep", mark);
      stepButton.type = "button";
      stepButton.setAttribute("aria-label", label);
      stepButton.addEventListener("click", () => onStep(step));
      corner.insertBefore(stepButton, close);
    }
    let from = null;
    panelApi.panel.addEventListener("touchstart", (event) => {
      from = event.touches.length === 1 && !event.target.closest("input, textarea, select, .dayTimesScroll, .pickerList") ? { x: event.touches[0].clientX, y: event.touches[0].clientY, page: pageAtEdges() } : null;
    }, { passive: true });
    panelApi.panel.addEventListener("touchend", (event) => {
      const touch = event.changedTouches[0];
      if (!from || !touch) return;
      const dx = touch.clientX - from.x;
      const dy = touch.clientY - from.y;
      const atEdge = dx < 0 ? from.page.right : from.page.left;
      from = null;
      if (atEdge && Math.abs(dx) >= 60 && Math.abs(dx) >= Math.abs(dy) * 1.5) onStep(dx < 0 ? 1 : -1);
    });
  }

  //#endregion

  // =====================================================================
  // #region THE FRACTALS, TO MANAGE (the Budgets, Calendars & Spreadsheets page) AND THEIR LINKS (Settings)
  // =====================================================================

  const HOURS_MOST_DAYS = LIMITS.hoursDays; // The most days the hours are added up over

  // Every fractal with its color, how many entries it has, its hours between the two days over the list (this week to
  // start), Export, Upload, and Per Budget. The card's Edit (Done while it's on) shows each one's Default, Edit, and ≡ to
  // move it, which stay put away until then. container: the card's list; it's drawn again whenever the calendar changes.
  function renderManager(container) {
    let managing = false;
    const editRow = el("div", "panelButtons fractalManageRow");
    const editToggle = button("Edit", "", () => {
      managing = !managing;
      editToggle.textContent = managing ? "Done" : "Edit";
      editToggle.setAttribute("aria-pressed", String(managing));
      draw();
    }, "Edit your Calendar Fractals: which one is the default, each one's own Edit, and their order");
    editToggle.setAttribute("aria-pressed", "false");
    editRow.append(editToggle);
    // The two days the hours are added up between (both included)
    const weekStart = addDays(today, -today.getDay());
    const fromBox = BudgetUI.dateField({ label: "Hours from", date: weekStart, hint: " " });
    const toBox = BudgetUI.dateField({ label: "To", date: addDays(weekStart, 6), hint: " " });
    const range = el("div", "fractalHoursRange");
    range.append(fromBox.el, toBox.el);
    range.querySelectorAll(".panelHint").forEach(hint => hint.remove()); // (The note under both says what they're for)
    const rangeNote = el("p", "panelHint fractalHoursNote");
    rangeNote.setAttribute("aria-live", "polite");
    for (const box of [fromBox, toBox]) box.input.addEventListener("change", () => draw());
    const days = () => {
      let from = fromBox.value();
      let to = toBox.value();
      if (!from || !to) return null;
      if (from > to) [from, to] = [to, from];
      if (to > addDays(from, HOURS_MOST_DAYS - 1)) to = addDays(from, HOURS_MOST_DAYS - 1);
      return { from: formatToYMD(from), to: formatToYMD(to) };
    };
    // (A change made with the keyboard draws the list again, or turns its control off while it saves: the same control of
    // the same fractal gets the keyboard back. focused: whether it had it as it was used)
    const focusAgain = (focused, id, control) => {
      if (focused) container.querySelector(`[data-fractal="${CSS.escape(String(id))}"] ${control}`)?.focus({ preventScroll: true });
    };
    // (The two days' boxes stay where they are while the list is drawn again, so one being typed in keeps its focus)
    const draw = () => {
      if (!data) {
        container.replaceChildren(el("p", "panelHint", "Couldn't load your calendar. Please refresh to try again."));
        return;
      }
      if (range.parentElement !== container) container.replaceChildren(editRow, range, rangeNote);
      const picked = days();
      const hours = picked ? hoursBetween(picked.from, picked.to) : new Map();
      rangeNote.textContent = picked
        ? "Each fractal's hours between these days (both included): the time its entries with a time take. All-day entries don't count."
        : "Type or pick both days to add up each fractal's hours.";
      const hoursOf = (id) => {
        const figure = el("span", "fractalHoursFigure", picked ? `${hours.get(String(id)) || 0} ${hours.get(String(id)) === 1 ? "hour" : "hours"}` : "");
        figure.hidden = !picked;
        return figure;
      };
      const list = el("ul", "budgetList budgetManager fractalManagerList");
      const ownItem = (fractal) => {
        const item = el("li", "budgetItem");
        const about = el("div", "budgetOpen");
        const name = el("span", "budgetName");
        name.translate = false;
        name.append(swatch(fractal.color), fractal.name);
        const count = entriesIn(fractal);
        about.append(name, hoursOf(fractal.id), el("span", "budgetDetail", `${count} ${count === 1 ? "entry" : "entries"}${data.links.fractals[fractal.id] ? " · calendar link on" : ""}`));
        const buttons = el("div", "budgetInvitationButtons");
        // Default: new entries start in it (pressed on the one that is)
        const isDefault = !!fractal.isDefault;
        const defaultButton = button(isDefault ? "Default ✓" : "Default", isDefault ? "primary" : "", async (event) => {
          if (isDefault) return toast(`${fractal.name} is already where new entries start.`);
          const pressed = event.currentTarget;
          const focused = document.activeElement === pressed;
          pressed.disabled = true;
          const result = await change("default", { id: fractal.id });
          if (!result.ok || result.data?.error) pressed.disabled = false;
          focusAgain(focused, fractal.id, ".fractalDefault");
          if (!result.ok || result.data?.error) {
            return toast(result.data?.error || problem(result, "Couldn't change the default. Please try again."), true);
          }
          toast(`New calendar entries start in ${fractal.name} now.`);
        }, isDefault ? `${fractal.name} is the default: new entries start in it` : `Make ${fractal.name} the default, where new entries start`);
        defaultButton.classList.add("fractalDefault");
        defaultButton.setAttribute("aria-pressed", String(isDefault));
        if (managing) buttons.append(defaultButton, button("Edit", "", (event) => openFractal(event.currentTarget, fractal), `Edit ${fractal.name}`));
        buttons.append(button("Export", "", (event) => openExport(event.currentTarget, fractal), `Export ${fractal.name} as a file`),
          button("Upload", "", (event) => openUpload(event.currentTarget, fractal), `Upload a calendar file to ${fractal.name}`));
        // Per Budget: the budget's, or the account's own
        const perBudget = perBudgetSwitch(!!fractal.perBudget);
        perBudget.input.setAttribute("aria-label", `Per Budget: ${fractal.name}`);
        perBudget.input.addEventListener("change", async () => {
          const on = perBudget.input.checked;
          const focused = document.activeElement === perBudget.input;
          perBudget.input.disabled = true;
          const result = await setPerBudget(fractal, on);
          if (!result.ok) {
            perBudget.input.checked = !on;
            perBudget.input.disabled = false;
          }
          focusAgain(focused, fractal.id, ".budgetOpen input");
        });
        about.append(perBudget.el);
        item.append(about, buttons);
        return item;
      };
      // (Holidays: its days, and Edit for its color)
      const holidaysItem = (fractal) => {
        const item = el("li", "budgetItem");
        const about = el("div", "budgetOpen");
        const name = el("span", "budgetName");
        name.append(swatch(fractal.color), fractal.name);
        about.append(name, el("span", "budgetDetail", "Every year's holidays, all day (they can't be changed)"));
        const buttons = el("div", "budgetInvitationButtons");
        if (managing) buttons.append(button("Edit", "", (event) => openHolidays(event.currentTarget, fractal), "Edit Holidays"));
        item.append(about, buttons);
        return item;
      };
      // (Meals: the budget's meals, and Edit for its color)
      const mealsItem = (fractal) => {
        const item = el("li", "budgetItem");
        const about = el("div", "budgetOpen");
        const name = el("span", "budgetName");
        name.append(swatch(fractal.color), fractal.name);
        const count = window.Kitchen.data().meals.length;
        about.append(name, el("span", "budgetDetail", `${count} meal ${count === 1 ? "entry" : "entries"} (from the Kitchen tab and New Entry's Meal)`));
        const buttons = el("div", "budgetInvitationButtons");
        if (managing) buttons.append(button("Edit", "", (event) => openMealsFractal(event.currentTarget, fractal), "Edit Meals"));
        item.append(about, buttons);
        return item;
      };
      // (Linked ones: where each comes from, and what went wrong reading it, if anything did)
      const linkedItem = (fractal) => {
        const item = el("li", "budgetItem");
        const about = el("div", "budgetOpen");
        const name = el("span", "budgetName");
        name.translate = false;
        name.append(swatch(fractal.color), fractal.name);
        const trouble = linkedProblem(fractal);
        about.append(name, hoursOf(fractal.id), BudgetUI.noTranslate(el("span", "budgetDetail", `Linked: ${linkedFrom(fractal).replace(/^The connected calendar /, "")}${trouble ? ` · ${trouble}` : ""}`)));
        const buttons = el("div", "budgetInvitationButtons");
        if (managing) buttons.append(button("Edit", "", (event) => openLinkedFractal(event.currentTarget, fractal), `Edit ${fractal.name}`));
        item.append(about, buttons);
        return item;
      };
      // Every fractal in the order kept with the budget, each with ≡ to move it (dragged, or with the arrow keys)
      const ordered = inOrder([...data.fractals, ...otherFractals()]);
      const save = (ids) => saveOrder(ids);
      ordered.forEach((fractal, at) => {
        const item = fractal.meals ? mealsItem(fractal) : fractal.holidays ? holidaysItem(fractal) : fractal.linked ? linkedItem(fractal) : ownItem(fractal);
        item.dataset.fractal = String(fractal.id);
        const handle = el("span", "prismHandle fractalHandle", "≡");
        handle.title = "Hold and drag to move, or use the up and down arrow keys";
        handle.setAttribute("aria-label", `Move ${fractal.name}`);
        if (managing && ordered.length > 1) {
          handle.addEventListener("pointerdown", (event) => dragToOrder(event, item, save));
          BudgetUI.keyMoves(handle, at, ordered.length, (to) => {
            const ids = ordered.map(other => String(other.id));
            ids.splice(to, 0, ids.splice(at, 1)[0]);
            save(ids).then(() => container.querySelector(`[data-fractal="${CSS.escape(String(fractal.id))}"] .fractalHandle`)?.focus({ preventScroll: true }));
          });
        } else {
          handle.hidden = true;
        }
        item.prepend(handle);
        list.append(item);
      });
      list.append(...data.fractalInvitations.map(fractalInvitationItem), ...data.invitations.map(invitationItem));
      const drawn = container.querySelector(":scope > .fractalManagerList");
      if (drawn) drawn.replaceWith(list);
      else container.append(list);
    };
    draw();
    document.addEventListener("fractals:changed", draw);
    // (The order, Holidays' color, and linked fractals are the budget's: another device's change to them comes this way)
    document.addEventListener("budget:updated", draw);
  }

  // The fractals (own, the budget's, linked, Holidays, and Meals, any of them) in the order kept with the budget
  // (sheetsData.fractalOrder, their ids: Process Budget.js saveFractalOrder; the icon's answer's on Quick Calendar), the rest
  // after them as they come
  function inOrder(list) {
    const sheets = budgetSheets();
    const order = sheets && Array.isArray(sheets.fractalOrder) ? sheets.fractalOrder.map(String) : [];
    if (order.length === 0) return list;
    const place = (fractal) => {
      const at = order.indexOf(String(fractal.id));
      return at === -1 ? order.length : at;
    };
    return list.map((fractal, at) => ({ fractal, at })).sort((a, b) => place(a.fractal) - place(b.fractal) || a.at - b.at).map(item => item.fractal);
  }

  // Keep a new order (the fractals' ids, top to bottom), and draw again: { ok }
  async function saveOrder(ids) {
    if (typeof saveFractalOrder !== "function") return { ok: false };
    const result = await saveFractalOrder(ids);
    if (!result.ok) toast(result.message || "Couldn't keep the new order. Please try again.", true);
    else BudgetUI.warnIfUnsaved(result);
    document.dispatchEvent(new CustomEvent("fractals:changed"));
    return result;
  }

  // Hold a fractal's ≡ (or a shard's: key "shard") and drag it up or down; save(ids) runs with the new order (each row's
  // data-<key>) when it's let go. The pointer is followed on the whole page (moving the item in the list would make the
  // browser let go of a pointer capture).
  function dragToOrder(event, item, save, key = "fractal") {
    event.preventDefault();
    const pointerId = event.pointerId;
    const list = item.parentElement;
    const order = () => [...list.querySelectorAll(`li[data-${key}]`)].map(other => other.dataset[key]);
    const startOrder = order().join();
    item.classList.add("dragging");
    const onMove = (moveEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const others = [...list.querySelectorAll(`li[data-${key}]`)].filter(other => other !== item);
      const before = others.find(other => moveEvent.clientY < Moves.restingBox(other).top + Moves.restingBox(other).height / 2);
      const place = (put) => Moves.glide(() => list.querySelectorAll(`li[data-${key}]`), put, { ms: 160 });
      if (before && item.nextElementSibling !== before) place(() => list.insertBefore(item, before));
      if (!before && others.length > 0 && others[others.length - 1].nextElementSibling !== item) place(() => others[others.length - 1].after(item));
    };
    const onEnd = (endEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);
      item.classList.remove("dragging");
      if (order().join() !== startOrder) save(order());
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onEnd);
    document.addEventListener("pointercancel", onEnd);
  }

  // A link in a box, with Copy, Share (the device's own share sheet, where it has one), and (calendar: true) buttons that
  // add it to Apple Calendar and Google Calendar
  function linkBox(link, label, { calendar = true } = {}) {
    const links = el("div", "fractalLinkBox");
    const box = el("input", "textInput");
    box.type = "text";
    box.readOnly = true;
    box.value = link;
    box.setAttribute("aria-label", `The calendar link for ${label}`);
    box.addEventListener("focus", () => box.select());
    const copy = button("Copy", "", async () => {
      try {
        await navigator.clipboard.writeText(link);
        toast("Copied the calendar link.");
      } catch {
        box.select();
        toast("Couldn't copy it. Select the link and copy it yourself.", true);
      }
    }, `Copy the calendar link for ${label}`);
    links.append(box, copy);
    if (typeof navigator.share === "function") {
      links.append(button("Share", "", async () => {
        try { await navigator.share({ title: `${label} calendar`, url: link }); } catch {}
      }, `Share the calendar link for ${label}`));
    }
    if (calendar) {
      const webcal = link.replace(/^https?:\/\//, "webcal://");
      const apple = el("a", "budgetButton", "Apple Calendar");
      apple.href = webcal;
      const google = el("a", "budgetButton", "Google Calendar");
      google.href = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`;
      google.target = "_blank";
      google.rel = "noopener noreferrer";
      links.append(apple, google);
    }
    return links;
  }

  // A fractal's calendar link (fractalId null: every calendar's), as a list item: its name, whether its link is on, Make A
  // Link (or New Link and Turn Off), and the link with its buttons. Settings' list and a fractal's Share window use it.
  function linkRow(fractalId, label, color, link) {
    const item = el("li", "budgetItem fractalLink");
    const about = el("div", "budgetOpen");
    const name = el("span", "budgetName");
    name.translate = false;
    if (color) name.append(swatch(color));
    name.append(label);
    about.append(name, el("span", "budgetDetail", link ? "Its link is on" : "No link"));
    const buttons = el("div", "budgetInvitationButtons");
    const turn = async (on) => {
      if (!on && !window.confirm(`Turn off the calendar link for ${label}? Calendars that added it stop getting it.`)) return;
      const result = await change("link", { fractal: fractalId, on });
      if (!result.ok) toast(problem(result, "That didn't work. Please try again."), true);
    };
    // (Each name starts with the button's own words, so a screen reader and voice control both find it)
    if (!link) buttons.append(button("Make A Link", "", () => turn(true), `Make A Link: a calendar link for ${label}`));
    else buttons.append(button("New Link", "", () => turn(true), `New Link: a new calendar link for ${label}`), button("Turn Off", "danger", () => turn(false), `Turn Off the calendar link for ${label}`));
    item.append(about, buttons);
    if (link) item.append(linkBox(link, label));
    return item;
  }

  // A fractal's Share window (from its Edit window): its calendar link, to add it to a calendar app or send it to someone,
  // drawn again as the link changes, and for one of the account's own, the people it's shared with (peopleBox). A linked
  // fractal shares the link it comes from.
  function openShare(origin, fractal) {
    let redraw = null;
    let people = null;
    const panelApi = BudgetUI.openPanel({
      origin,
      size: "small",
      stacked: true,
      title: `Share ${fractal.name}`,
      build(form, panel) {
        // (Made once, beside the link's part, so a name being typed stays as the list changes)
        people = !fractal.perBudget && !fractal.linked && !fractal.sharedBy && !fractal.holidays && !fractal.meals ? peopleBox(fractal, panel) : null;
        const box = el("div", "fractalShare");
        const draw = () => {
          const linked = linkedFractal(fractal.id);
          if (linked) {
            const source = linkedSource(linked);
            box.replaceChildren(el("p", "panelHint", "This fractal comes from another calendar, so sharing it shares that calendar's own link: anyone with it can see everything on that calendar."),
              source ? linkBox(source, fractal.name, { calendar: true }) : el("p", "panelText", "Its calendar's link couldn't be found."));
            return;
          }
          const list = el("ul", "budgetList budgetManager");
          list.append(linkRow(fractal.id, fractal.name, fractal.color, data?.links.fractals[fractal.id] || null));
          box.replaceChildren(el("p", "panelHint", "Its calendar link lets Apple Calendar, Google Calendar, Outlook, or anyone you send it to see this fractal's entries (they can't change them). Make A Link, then copy it, share it, or add it to a calendar app. New Link turns the old link off, and Turn Off stops it working. (To share one entry with another Prismal account, use Share with in that entry.)"), list);
        };
        draw();
        redraw = draw;
        document.addEventListener("fractals:changed", draw);
        form.append(...(people ? [people.el] : []), box, BudgetUI.buttonRow([{ label: "Close", onClick: () => panel.close() }]));
      }
    });
    watchClosed(panelApi, () => {
      document.removeEventListener("fractals:changed", redraw);
      if (people) people.stop();
    });
  }

  // One of the account's own fractals shared with other accounts, as a whole: a box for someone's username or email with
  // Can Edit (off to start: they see every entry, live, once they join; on, they add, change, and delete its entries too),
  // and each person it's shared with, with their Can Edit switch and Remove. Only its owner renames, deletes, or shares
  // it. { el, stop() (when its window closes) }
  function peopleBox(fractal, panel) {
    const wrap = el("div", "fractalPeople");
    const typed = BudgetUI.textField({ label: "Share with someone", placeholder: "Their username or email" });
    typed.input.maxLength = LIMITS.email;
    typed.input.autocomplete = "off";
    typed.input.spellcheck = false;
    typed.input.setAttribute("autocapitalize", "none");
    const canEdit = BudgetUI.checkboxField({ label: "Can Edit", checked: false });
    const list = el("ul", "budgetList budgetPeople");
    const invite = button("Share", "primary", async () => {
      panel.setError("");
      const to = typed.value();
      if (!to) return panel.setError("Type their username or email.");
      invite.disabled = true;
      const result = await change("people/share", { fractal: fractal.id, to, canEdit: canEdit.input.checked });
      invite.disabled = false;
      if (!result.ok) return panel.setError(problem(result, "Couldn't share it. Please try again."));
      if (result.data.error) return panel.setError(result.data.error);
      typed.input.value = "";
      toast(result.data.already === "joined" ? "It's already shared with them." : result.data.already === "invited" ? "They're already invited." : `Invited ${result.data.invited}. It shows in their Calendar Fractals for them to join.`);
    }, `Share ${fractal.name}`);
    const show = () => {
      const now = data ? data.fractals.find(item => item.id === fractal.id) : null;
      list.replaceChildren(...(now && now.people ? now.people : []).map(person => personRow(fractal, person, panel)));
      list.hidden = list.childElementCount === 0;
    };
    const row = el("div", "shareRow");
    row.append(typed.input, invite);
    typed.el.append(row);
    wrap.append(el("p", "panelHint", "Share the whole calendar with someone's Prismal Planning account: once they join, it's on their calendar, and they see every entry as you change it. With Can Edit, they can add, change, and delete its entries too. Only you can rename it, delete it, or share it."), typed.el, canEdit.el, list);
    show();
    document.addEventListener("fractals:changed", show);
    return { el: wrap, stop: () => document.removeEventListener("fractals:changed", show) };
  }

  // Someone one of the account's own fractals is shared with: their name, whether they joined, their Can Edit switch, and
  // Remove (or Cancel Invite). panel: the window it's in, which says what went wrong. Shared Users (the Budgets, Calendars & Spreadsheets page) uses it too.
  function personRow(fractal, person, panel) {
    const item = el("li", "budgetItem");
    const about = el("div", "budgetOpen");
    about.append(BudgetUI.noTranslate(el("span", "budgetName", person.name)), el("span", "budgetDetail", `${person.joined ? "Joined" : "Invited, hasn't joined yet"}${person.canEdit ? "" : ", can only look"}`));
    item.append(about);
    if (window.Budgets && window.Budgets.canEditSwitch) {
      item.append(window.Budgets.canEditSwitch(person, async (on) => {
        const result = await change("people/edit", { fractal: fractal.id, person: person.id, canEdit: on });
        if (!result.ok || result.data.error) {
          panel.setError(result.ok ? result.data.error : problem(result, "That didn't work. Please try again."));
          return false;
        }
        return true;
      }));
    }
    item.append(button(person.joined ? "Remove" : "Cancel Invite", "danger budgetShare", async () => {
      if (!window.confirm(person.joined ? `Stop sharing ${fractal.name} with ${person.name}? It goes off their calendar.` : `Take back the invitation to ${person.name}?`)) return;
      const result = await change("people/remove", { fractal: fractal.id, person: person.id });
      if (!result.ok) panel.setError(problem(result, "That didn't work. Please try again."));
    }, `${person.joined ? "Remove" : "Cancel Invite for"} ${person.name}`));
    return item;
  }

  // Settings' calendar links: one for every calendar, and one for each fractal, each turned on (a private link other
  // calendar apps can subscribe to) or off (the link stops working). container: the card's list.
  function renderLinks(container) {
    const draw = () => {
      container.replaceChildren();
      if (!data) {
        container.append(el("p", "panelHint", "Couldn't load your calendar. Please refresh to try again."));
        return;
      }
      const list = el("ul", "budgetList budgetManager");
      const row = linkRow;
      list.append(row(null, "Every calendar", "", data.links.all));
      for (const fractal of data.fractals) list.append(row(fractal.id, fractal.name, fractal.color, data.links.fractals[fractal.id] || null));
      container.append(list);
    };
    draw();
    document.addEventListener("fractals:changed", draw);
  }

  //#endregion

  // =====================================================================
  // #region SHARDS (preset calendar entries, like Quick Budget's prisms)
  // =====================================================================
  // A shard keeps what a new calendar entry fills in, to use again: a title, a Calendar Fractal, All day or its times
  // (with travel time), a location, and alerts, never a day (the API's readShard). They're the account's, made and changed
  // on the Quick Calendar page (Add Shard, Edit Shards), and picked there and in New Entry's Calendar Entry (Shards).

  // The shards: the Quick Calendar page's from its key's answers; New Entry's elsewhere from BudgetUI.presets
  const shardsHere = () => (data && Array.isArray(data.shards) ? data.shards : []);
  // (Resolves to the list, or null when New Entry's can't be read)
  async function shardsNow() {
    if (store.quick) return shardsHere();
    const got = await BudgetUI.presets();
    return got ? got.shards : null;
  }

  // A shard's times in words ("9:00 AM to 10:00 AM", "All day"), or ""
  function shardTimes(shard) {
    if (shard.allDay) return "All day";
    if (!shard.startTime) return "";
    const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    return `${timeText(minutes(shard.startTime))} to ${timeText(minutes(shard.endTime))}`;
  }

  // A shard's name: its title, or its fractal's, or its times, or its location
  function shardLabel(shard) {
    return shard.title || (shard.fractal ? nameOf(shard.fractal) : "") || shardTimes(shard) || (shard.location ? shard.location.text : "") || "A shard";
  }

  // What a shard keeps besides its name, in words
  function shardDetail(shard) {
    return [shard.title && shard.fractal ? nameOf(shard.fractal) : "", shardTimes(shard), shard.location && shard.title ? shard.location.text : ""].filter(Boolean).join(", ");
  }

  // New Entry's Shards: tapping one puts what it keeps into the form. Signed in, Add Shard saves what the form has now as
  // one more (the Quick Calendar page has its own Add Shard).
  async function pickShard(origin, fields) {
    const shards = await shardsNow();
    if (!shards) return toast("Couldn't read your shards just now. Check your connection and try again.", true);
    const add = store.quick ? null : {
      label: "Add Shard",
      hint: "Add Shard keeps what New Entry has filled in now (its title, Calendar Fractal, All day or its times, travel time, location, and alerts, never its day) as a shard, here and on Quick Calendar icons.",
      run: () => {
        const { shard, error } = fields.shardFrom();
        if (error) return { error };
        if (shards.length >= LIMITS.shards) return { error: `You can have up to ${LIMITS.shards} shards. Delete one on a Quick Calendar icon's page first.` };
        return BudgetUI.addPreset("shard", shard, shardLabel(shard));
      }
    };
    BudgetUI.openPicker({
      origin,
      title: "Shards",
      add,
      empty: store.quick ? "No shards yet. Tap Add Shard on this page to keep a calendar entry you add often." : "No shards yet. Fill in New Entry and tap Add Shard, or make them on a Quick Calendar icon's page.",
      items: shards.map(shard => ({ shard, title: shardLabel(shard), detail: shardDetail(shard), color: shard.color })),
      onPick: ({ shard }) => {
        fields.fill(shard);
        fields.titleInput.focus({ preventScroll: true });
      }
    });
  }

  // New Shard's and Change Shard's fields: what a shard can keep, and its button's card color. read(): { shard } or
  // { error }.
  function shardFields(shard = null) {
    const fractals = data ? inOrder(data.fractals.filter(fractal => fractal.canChange !== false)) : [];
    const titleField = BudgetUI.textField({ label: "Title", value: shard ? shard.title : "", placeholder: "Like Gym or Team Meeting", optional: true, maxLength: MAX_TITLE });
    const fractalField = BudgetUI.selectField({
      label: "Calendar Fractal",
      options: [{ value: "", label: "Not kept (New Entry's own)" }, ...fractals.map(fractal => ({ value: fractal.id, label: fractal.name }))],
      value: shard && shard.fractal && fractals.some(fractal => fractal.id === shard.fractal) ? shard.fractal : ""
    });
    const timing = BudgetUI.selectField({
      label: "When",
      options: [{ value: "times", label: "These times" }, { value: "allDay", label: "All day" }, { value: "none", label: "Not kept" }],
      value: shard ? (shard.allDay ? "allDay" : shard.startTime ? "times" : "none") : "times"
    });
    const startTime = timeBox(shard && shard.startTime ? shard.startTime : "09:00", "Start time");
    const endTime = timeBox(shard && shard.endTime ? shard.endTime : "10:00", "End time");
    const times = el("div", "dateRow shardTimes");
    times.append(startTime, el("span", "shardTimesTo", "to"), endTime);
    const timesField = BudgetUI.field("Times", times, { hint: "An end before the start ends the next day." });
    const travel = BudgetUI.selectField({
      label: "Travel time",
      options: TRAVEL_CHOICES.map(minutes => ({ value: minutes, label: minutes === 0 ? "None" : minutes < 60 ? `${minutes} minutes` : `${minutes / 60} ${minutes === 60 ? "hour" : "hours"}` })),
      value: shard && TRAVEL_CHOICES.includes(shard.travel) ? shard.travel : 0
    });
    const location = locationField(shard ? shard.location : null);
    const alerts = alertsField(shard ? shard.alerts || [] : []);
    const color = BudgetUI.colorField(shard && shard.color, { label: "Card color", none: "No color", hint: "Its button on this page shows in this color." });
    const showParts = () => {
      timesField.hidden = travel.el.hidden = timing.value() !== "times";
    };
    timing.input.addEventListener("change", showParts);
    showParts();
    return {
      els: [titleField.el, fractalField.el, timing.el, timesField, travel.el, location.el, alerts.el, color.el],
      read() {
        const keep = timing.value();
        const start = startTime.value.slice(0, 5);
        const end = endTime.value.slice(0, 5);
        if (keep === "times" && (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end))) return { error: "Pick the time it starts and the time it ends." };
        if (keep === "times" && start === end) return { error: "Pick an end time other than its start time." };
        const list = alerts.value();
        if (!list) return { error: `Each alert is 0 to ${LIMITS.frequencyCount} minutes, days, weeks, or months before or after it starts.` };
        const made = {
          title: titleField.value(), fractal: Number(fractalField.value()) || null,
          ...(keep === "allDay" ? { allDay: true } : {}),
          ...(keep === "times" ? { startTime: start, endTime: end, ...(Number(travel.value()) ? { travel: Number(travel.value()) } : {}) } : {}),
          ...(location.value() ? { location: location.value() } : {}), ...(list.length > 0 ? { alerts: list } : {}), ...(color.value() ? { color: color.value() } : {})
        };
        if (!made.title && !made.fractal && keep === "none" && !made.location) return { error: "Fill in or pick at least one thing for this shard: a title, a calendar fractal, when it is, or a location." };
        return { shard: made };
      }
    };
  }

  // Save the whole list of shards (the Quick Calendar page's store, with its key), and draw them again: true when saved
  async function saveShards(list) {
    const before = shardsHere().length;
    const result = store.saveShards ? await store.saveShards(list) : { ok: false, status: 403, data: null };
    if (!result.ok || !result.data || !Array.isArray(result.data.shards)) {
      toast(problem(result, "Couldn't save the shards. Please try again."), true);
      return false;
    }
    data.shards = result.data.shards;
    if (data.shards.length > before) Limits.near("shards", data.shards.length);
    renderShards();
    return true;
  }

  // New Shard (at: null) or Change Shard (at: its place in the list)
  function openShardForm(origin, at = null) {
    const list = shardsHere();
    const shard = at === null ? null : list[at];
    BudgetUI.openPanel({
      origin,
      size: "large",
      title: shard ? "Change Shard" : "New Shard",
      build(form, panel) {
        panel.panel.classList.add("eventPanel", "prismDraft");
        const fields = shardFields(shard);
        form.append(el("p", "panelHint prismDraftHint", "Fill in or pick only what this shard should keep. A shard never keeps a day: New Entry puts it on the day it's for."), ...fields.els, BudgetUI.buttonRow([
          { label: "Save Shard", kind: "primary", type: "submit" },
          { label: "Cancel", onClick: () => panel.close() }
        ]));
        form.addEventListener("submit", async (submitted) => {
          submitted.preventDefault();
          panel.setError("");
          const { shard: made, error } = fields.read();
          if (error) return panel.setError(error);
          if (!shard && list.length >= LIMITS.shards) return panel.setError(`You can have up to ${LIMITS.shards} shards. Delete one in Edit Shards first.`);
          panel.setBusy(true);
          const saved = await saveShards(shard ? list.map((old, i) => (i === at ? made : old)) : [...list, made]);
          panel.setBusy(false);
          if (!saved) return;
          panel.close();
          toast(`${shard ? "Shard changed" : "Shard saved"}: ${shardLabel(made)}.`);
        });
      }
    });
  }

  // A shard's card color on its button or its row in Edit Shards (like a prism's): its edge, and a little over the glass
  function colorShard(node, shard) {
    const color = BudgetUI.readColor(shard.color);
    node.classList.toggle("hasColor", !!color);
    if (!color) return;
    node.style.setProperty("--cardColor", color);
    node.style.setProperty("--cardTint", BudgetUI.colorTint(color, 0.3));
  }

  let editingShards = false; // Edit Shards is on

  // The Quick Calendar page's Shards: a button for each (it opens New Entry filled in from it), Add Shard, its ?, and Edit
  // Shards (each row: ≡ to drag it, or the arrow keys; its name to change it; × to delete it)
  function wireShards() {
    const section = document.getElementById("shardSection");
    if (!section || section.dataset.wired) return;
    section.dataset.wired = "1";
    document.getElementById("addShardButton").addEventListener("click", (event) => openShardForm(event.currentTarget));
    const help = document.getElementById("shardHelp");
    const helpButton = document.getElementById("shardHelpButton");
    helpButton.addEventListener("click", () => {
      help.hidden = !help.hidden;
      helpButton.setAttribute("aria-expanded", String(!help.hidden));
    });
    document.getElementById("editShardsButton").addEventListener("click", () => {
      editingShards = !editingShards;
      renderShards();
    });
    document.addEventListener("fractals:changed", renderShards);
    section.hidden = false;
    renderShards();
  }

  // The shards as they are now: a button for each, or with Edit Shards on, a row for each; and the words for none
  function renderShards() {
    const list = document.getElementById("shardList");
    if (!list) return;
    const shards = shardsHere();
    if (shards.length === 0) editingShards = false;
    list.classList.toggle("isEditing", editingShards);
    list.replaceChildren(...shards.map((shard, at) => (editingShards ? shardEditRow(shard, at, shards) : shardButton(shard))));
    document.getElementById("shardEmpty").hidden = shards.length > 0;
    const edit = document.getElementById("editShardsButton");
    edit.hidden = shards.length === 0;
    edit.textContent = editingShards ? "Done" : "Edit Shards";
    edit.classList.toggle("primary", editingShards);
  }

  // A shard's button, in its card color: New Entry, filled in from it, on today
  function shardButton(shard) {
    const item = el("li", "prismItem");
    const button = BudgetUI.noTranslate(el("button", "budgetButton prismButton", shardLabel(shard)));
    button.type = "button";
    const detail = shardDetail(shard);
    button.setAttribute("aria-label", detail ? `${shardLabel(shard)}, ${detail}` : shardLabel(shard));
    colorShard(button, shard);
    button.addEventListener("click", (event) => openNewEvent(event.currentTarget, { date: today, shard }));
    item.append(button);
    return item;
  }

  // A shard's row in Edit Shards: ≡ to drag it (or the arrow keys), its name to change it, and × to delete it
  function shardEditRow(shard, at, shards) {
    const label = shardLabel(shard);
    const item = el("li", "prismItem prismEditRow");
    item.dataset.shard = String(at);
    colorShard(item, shard);
    const handle = el("span", "prismHandle", "≡");
    handle.setAttribute("aria-label", `Move ${label} (arrow keys)`);
    handle.addEventListener("pointerdown", (event) => dragToOrder(event, item, (order) => saveShards(order.map(index => shards[Number(index)])), "shard"));
    BudgetUI.keyMoves(handle, at, shards.length, async (to) => {
      const next = [...shards];
      next.splice(to, 0, next.splice(at, 1)[0]);
      await saveShards(next);
      document.querySelectorAll("#shardList .prismHandle")[to]?.focus({ preventScroll: true });
    });
    const change = BudgetUI.noTranslate(el("button", "prismLabel", label));
    change.type = "button";
    change.setAttribute("aria-label", `Change ${label}`);
    change.addEventListener("click", (event) => openShardForm(event.currentTarget, at));
    const remove = el("button", "panelClose prismDelete", "×");
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete ${label}`);
    remove.addEventListener("click", async () => {
      if (!window.confirm(`Delete the shard ${label}?`)) return;
      if (await saveShards(shards.filter((_, i) => i !== at))) toast(`Deleted the shard ${label}.`);
    });
    item.append(handle, change, remove);
    return item;
  }

  //#endregion

  return {
    SHARED,
    load,
    look,
    withOthers,
    change,
    call,
    took,
    problem,
    data: () => data,
    useStore(other) { store = { ...store, ...other }; },
    takeStep,
    isQuick: () => store.quick,
    live,
    rememberIcon,
    ownIcons,
    view,
    setView,
    shows,
    setShows,
    viewChecks,
    isShown,
    listMode,
    colorOf,
    nameOf,
    textOn,
    MEALS_ID,
    prepare,
    eventsOn,
    renderDay,
    listLines,
    openLine,
    dayZoomed,
    isShortMeal,
    wirePicker,
    openList,
    openFractal,
    openNewEvent,
    wireShards,
    openEvent,
    markGone,
    quickMenu,
    openShare,
    personRow,
    kindSwitch,
    addSteps,
    whenWords,
    partWords,
    timeText,
    renderManager,
    renderLinks,
    readLinked,
    linkedFractals,
    linkedFractal,
    openLinkedFractal,
    colorField,
    nextColor,
    tryLink,
    swatch,
    occurrences,
    occurrencesBetween
  };
})();
