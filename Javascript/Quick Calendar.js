// Quick Calendar: the page a home screen icon opens (/quickcal.html?key=...), with no login. The key in its link (made
// by Home's Quick Calendar button, while signed in) reads the account's calendar and changes it; it never sees the
// budget. With Settings' Full Editing on (as it starts), entries go straight on the calendar and the ones there change
// and delete as on Home. With it off, an entry added here waits (the API's fractal_waiting) until Prismal Planning opens
// on the device that made the icon, where it joins the calendar by itself, or until someone adds it from Home's card on
// another device. Until then it shows here with a dashed edge, and can be changed or deleted here. Entries already on the
// calendar only show then.
// The page borrows the day zooming from Process Budget.js (which loads no budget here) and the calendar from Fractals.js.
// Its budget's meals show in the Meals fractal (Kitchen.js, from the icon's answer: never the Pantry), and New Entry's Meal
// adds one that waits the same way, filled in from the budget's recipes if you like (Kitchen UI.js).

(() => {
  "use strict";

  const params = new URLSearchParams(location.search);
  const key = params.get("key") || "";
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const WAITING = "waiting:"; // How a waiting entry's id starts here (the calendar's own ids never do)
  const WAITING_MEAL = "waiting"; // How a waiting meal's id starts here (a meal's own id never does: Kitchen.js isWaiting)
  const CALENDAR_DAYS = 35; // Five weeks, like Home's calendar
  const status = document.getElementById("dataStatus");
  // The calendar goes from the Sunday a year before today through the Saturday five years after it
  const yearAgo = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
  const fiveYears = new Date(today.getFullYear() + 5, today.getMonth(), today.getDate());
  const range = { first: addDays(yearAgo, -yearAgo.getDay()), last: addDays(fiveYears, 6 - fiveYears.getDay()) };
  let viewAnchor = today;
  let viewStart = addDays(today, -today.getDay());

  // Just set up from Home: show how to add it to the home screen, and drop setup=1 from the address (so the icon's link
  // is only the page, its key, and this device's theme: a phone's home screen app can keep its own storage, and starts
  // from this link)
  if (key && params.has("setup")) {
    document.getElementById("setupCard").hidden = RUNNING_AS_APP; // (Opened from the icon, it's on the home screen already)
    const look = window.Themes ? Themes.lookQuery() : "";
    history.replaceState(null, "", `${location.pathname}?key=${encodeURIComponent(key)}${look ? `&${look}` : ""}`);
  }

  // Home goes on when this browser is signed in, and straight to the login page when it isn't, keeping this page's theme
  // on the way (Themes.lookQuery in Boot.js), like Quick Budget's (Quick Entry.js). Worked out as it's tapped, since this
  // page can stay open for days. In a home screen icon's app too, so the app stays where it was left (Layout.js): on a
  // phone whose apps keep their own storage, that's a sign-in of the app's own.
  const homeLink = document.querySelector('.navButtons a[href="/"]');
  const loginLink = () => {
    const look = window.Themes ? Themes.lookQuery() : "";
    return look ? `/login.html?${look}` : "/login.html";
  };
  if (homeLink && !signedInNow()) homeLink.setAttribute("href", loginLink());
  homeLink?.addEventListener("click", () => {
    homeLink.setAttribute("href", signedInNow() ? "/" : loginLink());
  });

  // One request with the key: { ok, status, data }, where data is the calendar as Fractals.js takes it (the entries this
  // icon added that are still waiting shown with the rest, each marked waiting). Its budget's meals go to Kitchen.js, with
  // the meals this icon added that are still waiting.
  async function ask(route, body = {}) {
    const result = await window.Fractals.call(`/api/quickcal/${route}`, { key, ...body });
    if (!result.ok || !result.data || !Array.isArray(result.data.fractals)) return result;
    keepIconCopy("quickcal", key, result.data); // (What it shows now, for the next time it opens: see WHAT AN ICON'S PAGE SHOWED LAST)
    return { ...result, data: fromAnswer(result.data) };
  }

  // The API's answer as the page takes it (above): its meals to Kitchen.js, and its waiting entries with the rest
  function fromAnswer(answer) {
    const queued = Array.isArray(answer.meals) ? answer.meals : [];
    window.Kitchen.useData(answer.kitchen, queued.map(item => ({ ...item.meal, id: `${WAITING_MEAL}${item.id}`, waiting: item.id })));
    const fallback = answer.fractals[0] ? answer.fractals[0].id : null;
    const waiting = answer.waiting.map(item => ({
      ...item.event,
      id: `${WAITING}${item.id}`,
      fractal: answer.fractals.some(fractal => fractal.id === item.fractal) ? item.fractal : fallback,
      owned: true,
      waiting: true,
      people: []
    }));
    return { ...answer, events: [...answer.events, ...waiting], waiting: [], waitingHere: waiting.length, saved: typeof answer.saved === "string" ? answer.saved : null };
  }

  // While the page shows what it had last (the server's answer is on its way, or can't come), nothing on it can be changed:
  // New Entry is held back, and a change asked for anyway says why
  let showingCopy = false;
  const COPY_WORDS = "This shows your calendar as it was the last time it opened. Changes wait until it's back in touch with Prismal Planning.";
  const copyRefusal = () => Promise.resolve({ ok: false, status: 0, data: { error: COPY_WORDS } });
  function showCopy(state) {
    showingCopy = state !== "fresh";
    showIconFreshness(document.getElementById("calendarCard"), state);
    document.getElementById("quickCalendarControls").inert = showingCopy;
    document.getElementById("shardSection").inert = showingCopy;
  }

  // A new entry or meal that's waiting: once the entries waiting come near how many can (LIMITS.waitingEntries), a toast says so
  function nearWaiting(result) {
    if (result.ok && result.data) Limits.near("waitingEntries", result.data.waitingCount);
    return result;
  }

  // Settings' Full Editing (the API's answer says): entries change as on Home. With it off, a new entry waits, a waiting
  // one can be changed or deleted, and the ones already on the calendar stay as they are.
  const fullEdit = () => !!(window.Fractals.data() && window.Fractals.data().fullEdit);
  const OFF_WORDS = "Sign in to Prismal Planning to change an entry that's already on your calendar, or turn on Full Editing for Quick Calendar icons in Settings.";
  const offRefusal = () => Promise.resolve({ ok: false, status: 403, data: { error: OFF_WORDS } });

  // A change with Full Editing, straight to the calendar. Turned off in Settings since the page read the calendar, it
  // reads it again, so its entries only show.
  async function edit(route, body) {
    const result = await ask(route, body);
    if (result.status === 403 && result.data && result.data.fullEditOff) {
      const fresh = await ask("check");
      if (fresh.ok && fresh.data && Array.isArray(fresh.data.fractals)) window.Fractals.took(fresh.data);
    }
    return result;
  }

  // The calendar is read and changed with the key (above). A packed entry (more than a month back) comes back into the
  // list before it's changed or deleted, as on Home (Fractals.live).
  window.Fractals.useStore({
    quick: true,
    load: () => ask("check"),
    save: async (id, fractal, event, sharesFrom = null) => {
      if (showingCopy) return copyRefusal();
      if (id && id.startsWith(WAITING)) return ask("change", { id: Number(id.slice(WAITING.length)), fractal, event });
      const wait = () => ask("entry", { fractal, event }).then(nearWaiting);
      if (!fullEdit()) return id ? offRefusal() : wait();
      const result = (await window.Fractals.live(id)) || (await edit("event", { ...(id ? { id } : {}), fractal, event, ...(sharesFrom ? { sharesFrom } : {}) }));
      // (Full Editing turned off since the page read the calendar: a new entry waits, as it does with it off)
      return !id && result.data && result.data.fullEditOff ? wait() : result;
    },
    // The account's shards, the whole list (Fractals.js SHARDS): { ok, data: { shards } }
    saveShards: (shards) => (showingCopy ? copyRefusal() : window.Fractals.call("/api/quickcal/shards", { key, shards })),
    // Packed entries, more than a month back (Fractals.js OLDER ENTRIES), read with the key, and one brought back to be
    // changed (with Full Editing)
    archive: (from, to) => window.Fractals.call("/api/quickcal/archive", { key, from, to }),
    restore: (fractal, month, id) => edit("archive/restore", { fractal, month, id }),
    remove: async (id) => {
      if (showingCopy) return copyRefusal();
      if (id.startsWith(WAITING)) return ask("unqueue", { id: Number(id.slice(WAITING.length)) });
      return fullEdit() ? (await window.Fractals.live(id)) || edit("event/delete", { id }) : offRefusal();
    },
    // A linked Calendar Fractal of the icon's budget (a calendar shared from elsewhere), read by the API with the key: its
    // calendar file, or a problem to show (one the server named waits, like Home's: Calendars.CalendarReadError)
    async readLinked(id) {
      const result = await window.Fractals.call("/api/quickcal/linked", { key, id });
      if (result.ok && result.data && typeof result.data.text === "string") return result.data.text;
      const words = window.Fractals.problem(result, "Couldn't read that calendar just now.");
      throw new Calendars.CalendarReadError(words, result.status >= 400 && result.status < 500 && result.status !== 429);
    }
  });

  // Meals: one added here waits (the API's fractal_waiting) like a calendar entry, and can be changed or deleted here until
  // it joins the budget; the budget's own only show. What's sent is checked the way the budget will check it.
  window.KitchenUI.useStore({
    locked: (meal) => !window.Kitchen.isWaiting(meal),
    async save(fields, options, meal) {
      if (showingCopy) return { ok: false, message: COPY_WORDS };
      let checked;
      try {
        checked = window.Kitchen.checkMeal(fields);
      } catch (error) {
        return { ok: false, message: error.message };
      }
      const shown = window.Kitchen.mealView(checked);
      const sent = { title: shown.title, start: checked.start, repeat: checked.repeat || null, until: checked.until || null, foods: shown.foods, notes: shown.notes, recipe: checked.recipe || null, ...(checked.amount ? { amount: checked.amount } : {}) };
      const result = meal ? await ask("mealchange", { id: meal.waiting, meal: sent }) : nearWaiting(await ask("meal", { meal: sent }));
      if (!result.ok || !result.data) return { ok: false, message: window.Fractals.problem(result, "Couldn't save it. Please try again.") };
      if (Array.isArray(result.data.fractals)) window.Fractals.took(result.data);
      if (result.data.error) return { ok: false, message: result.data.error };
      return { ok: true, toast: `${meal ? "Saved" : "Added"} ${shown.title}. It joins your calendar the next time Prismal Planning opens.` };
    },
    async remove(meal) {
      if (showingCopy) return { ok: false, message: COPY_WORDS };
      const result = await ask("unqueue", { id: meal.waiting });
      if (!result.ok || !result.data) return { ok: false, message: window.Fractals.problem(result, "Couldn't delete it. Please try again.") };
      if (Array.isArray(result.data.fractals)) window.Fractals.took(result.data);
      return result.data.error ? { ok: false, message: result.data.error } : { ok: true };
    }
  });

  // Move the calendar so a day is in its first week (kept inside its range). An open day closes first, unless keepDay (the
  // calendar is moving to it: showWeeksOf).
  function moveCalendar(date, keepDay = false) {
    const anchor = date < range.first ? range.first : date > range.last ? range.last : createSafeMidnight(date);
    const latest = addDays(range.last, -(CALENDAR_DAYS - 1));
    const start = addDays(anchor, -anchor.getDay());
    const shown = viewStart ? viewStart.getTime() : 0;
    viewAnchor = anchor;
    viewStart = start > latest ? latest : start;
    listScrollTo = "today";
    if (activeEditCell && !keepDay) closeZoomedDay(true);
    renderCalendar();
    if (!keepDay) BudgetUI.slideWeeks(viewStart.getTime() - shown);
  }
  // The weeks with a day in them, for one that's opening (Process Budget.js openDayOf)
  window.showWeeksOf = (date) => moveCalendar(date, true);

  // Draw the five weeks showing: each day's date and its calendar entries (fillGuestDay in Process Budget.js draws a day
  // with no budget lines the same way Home does), the header's month and year, and how many entries are waiting
  function renderCalendar() {
    window.Fractals.prepare(formatToYMD(viewStart), formatToYMD(addDays(viewStart, CALENDAR_DAYS - 1)));
    document.querySelectorAll(".elastic-table:not(.guestDays) td").forEach((td, index) => {
      const date = addDays(viewStart, index);
      fillGuestDay(td, { date, text: formatToMMDD(date), kind: "blank" });
    });
    document.getElementById("calendarMonth").value = String(viewAnchor.getMonth());
    document.getElementById("calendarYear").value = String(viewAnchor.getFullYear());
    document.getElementById("calendarPrev").disabled = new Date(viewAnchor.getFullYear(), viewAnchor.getMonth(), 0) < range.first;
    document.getElementById("calendarNext").disabled = new Date(viewAnchor.getFullYear(), viewAnchor.getMonth() + 1, 1) > range.last;
    document.getElementById("calendarToday").classList.toggle("isCurrent", viewStart.getTime() === addDays(today, -today.getDay()).getTime());
    const waiting = window.Fractals.data().events.filter(event => event.waiting).length + window.Kitchen.data().meals.filter(window.Kitchen.isWaiting).length;
    renderList();
    BudgetUI.markTapAdded();
    BudgetUI.daysDrawn(viewStart.getTime());
    const note = document.getElementById("waitingNote");
    note.hidden = waiting === 0;
    note.textContent = `${waiting} ${waiting === 1 ? "entry is" : "entries are"} waiting to join your calendar (the ${waiting === 1 ? "one" : "ones"} with a dashed edge). ${waiting === 1 ? "It joins" : "They join"} the next time Prismal Planning opens on the device that made this icon. Tap one to change it or delete it.`;
  }

  // List Mode: the five weeks as one list, like Home's (Calendar Page.js LIST MODE), with each day's calendar entries and
  // a + for a new one on it. On or off is kept on this device for each icon (LIST_KEY: the icons with it on, each known by
  // a short scramble of its key, never the key itself; the newest LIST_ICONS).
  const LIST_KEY = "prismal_quickcal_list";
  const LIST_ICONS = 20;
  const FULL_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const iconMark = (() => {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < key.length; i++) {
      h1 = Math.imul(h1 ^ key.charCodeAt(i), 2654435761);
      h2 = Math.imul(h2 ^ key.charCodeAt(i), 1597334677);
    }
    return ((h2 >>> 0).toString(36) + (h1 >>> 0).toString(36)).slice(0, 12);
  })();
  const listIcons = () => {
    try {
      const kept = JSON.parse(localStorage.getItem(LIST_KEY) || "[]");
      return Array.isArray(kept) ? kept.filter(mark => typeof mark === "string") : [];
    } catch (e) {
      return [];
    }
  };
  const listOn = () => listIcons().includes(iconMark);
  let listScrollTo = "today"; // Once the list is drawn: "today" scrolls to today (or the top), null leaves it where it was

  // List Mode's switch (kept for this icon) and the list's taps: a day for Tap To Add while it's on, a day's +, an entry
  function wireListMode() {
    const toggle = document.getElementById("listModeSwitch");
    const list = document.getElementById("calendarList");
    toggle.checked = listOn();
    toggle.addEventListener("change", () => {
      const others = listIcons().filter(mark => mark !== iconMark);
      try {
        localStorage.setItem(LIST_KEY, JSON.stringify((toggle.checked ? [iconMark, ...others] : others).slice(0, LIST_ICONS)));
      } catch (e) {}
      if (activeEditCell) closeZoomedDay(true);
      listScrollTo = "today";
      renderList();
    });
    list.addEventListener("click", (event) => {
      // (Tap To Add: a tapped day goes on New Entry's More Start Days instead)
      const dayEl = event.target.closest(".listDay");
      if (dayEl && BudgetUI.tapAddActive()) return BudgetUI.pickDate(createSafeMidnight(dayEl.dataset.date, true), dayEl);
      const add = event.target.closest(".listDayAdd");
      if (add) return window.Fractals.openNewEvent(add, { date: createSafeMidnight(add.closest(".listDay").dataset.date, true) });
      const line = event.target.closest(".fractalEvent");
      if (line) window.Fractals.openLine(line);
    });
    // (An entry held down or right-clicked: its quick menu, as in the table)
    BudgetUI.wireQuickMenus(list, ".fractalEvent", (target, point) => window.Fractals.quickMenu(target, point));
  }

  // The list, while List Mode is on (the table otherwise)
  function renderList() {
    const list = document.getElementById("calendarList");
    const table = document.querySelector("#calendarCard .elastic-table");
    const on = listOn();
    list.hidden = !on;
    table.hidden = on;
    document.getElementById("calendarCard").classList.toggle("isListMode", on);
    if (!on) {
      list.replaceChildren();
      return;
    }
    const kept = list.scrollTop;
    const fragment = document.createDocumentFragment();
    let todayEl = null;
    for (let index = 0; index < CALENDAR_DAYS; index++) {
      const date = addDays(viewStart, index);
      const section = BudgetUI.element("section", "listDay");
      section.dataset.date = formatToMMDDYYYY(date);
      section.classList.toggle("isToday", date.getTime() === today.getTime());
      section.classList.toggle("isPast", date < today);
      if (date.getTime() === today.getTime()) todayEl = section;
      const head = BudgetUI.element("div", "listDayHead");
      const name = BudgetUI.element("h3", "listDayName");
      name.append(BudgetUI.element("span", "listWeekday", FULL_WEEKDAYS[date.getDay()]), " ",
        BudgetUI.noTranslate(BudgetUI.element("span", "", date.getFullYear() === today.getFullYear() ? showDay(date) : showDate(date))));
      const add = BudgetUI.element("button", "listDayAdd", "+");
      add.type = "button";
      add.setAttribute("aria-label", `New entry on ${FULL_WEEKDAYS[date.getDay()]} ${showDate(date)}`);
      head.append(name, add);
      section.append(head);
      const events = window.Fractals.listLines(date);
      section.append(...events);
      if (events.length === 0) section.append(BudgetUI.element("p", "listDayEmpty", "Nothing on this day"));
      fragment.append(section);
    }
    list.replaceChildren(fragment);
    if (listScrollTo === "today") list.scrollTop = todayEl ? todayEl.offsetTop - list.firstElementChild.offsetTop : 0;
    else list.scrollTop = kept;
    listScrollTo = null;
  }

  // The header: Calendar Fractals, Today, the month (a list) with its ‹ and ›, the year (like Home's), and List Mode
  function wireHeader() {
    wireListMode();
    window.Fractals.wirePicker(document.getElementById("fractalPicker"));
    // (‹ from partway through a month goes to that month's first week before the month before it, like Home's)
    const stepMonth = (step) => moveCalendar(new Date(viewAnchor.getFullYear(), viewAnchor.getMonth() + (step < 0 && viewAnchor.getDate() !== 1 ? 0 : step), 1));
    document.getElementById("calendarPrev").addEventListener("click", () => stepMonth(-1));
    document.getElementById("calendarNext").addEventListener("click", () => stepMonth(1));
    document.getElementById("calendarToday").addEventListener("click", () => moveCalendar(today));
    const month = document.getElementById("calendarMonth");
    MONTHS.forEach((name, index) => month.appendChild(new Option(name, String(index))));
    month.addEventListener("change", () => moveCalendar(new Date(viewAnchor.getFullYear(), Number(month.value), 1)));
    const year = document.getElementById("calendarYear");
    for (let y = range.first.getFullYear(); y <= range.last.getFullYear(); y++) year.appendChild(new Option(String(y), String(y)));
    year.addEventListener("change", () => {
      const lastDay = new Date(Number(year.value), viewAnchor.getMonth() + 1, 0).getDate();
      moveCalendar(new Date(Number(year.value), viewAnchor.getMonth(), Math.min(viewAnchor.getDate(), lastDay)));
    });
    document.getElementById("addEventButton").addEventListener("click", (event) => window.Fractals.openNewEvent(event.currentTarget, { date: today }));
    // While a date box is waiting, tapping a day fills it in instead of opening the day (like on Home)
    document.querySelector(".elastic-table").addEventListener("click", BudgetUI.pickTappedDay, true);
    // An entry right-clicked in the weeks: its quick menu, as on Home, with Full Editing (Fractals.quickMenu; with it off, or
    // for one waiting, it opens as a tap opens it)
    const QUICK_LINES = ".fractalEvent, .dayMark[data-event]";
    BudgetUI.wireQuickMenus(document.querySelector(".elastic-table"), QUICK_LINES,
      (target, point) => (target.closest("td")?.classList.contains("isZoomClosing") || window.CalendarLook?.glassOn() ? false : window.Fractals.quickMenu(target, point)),
      BudgetUI.dayLineUnder(QUICK_LINES));
  }

  // The calendar's entries or the fractals checked changed: the days draw again (the open one too)
  document.addEventListener("fractals:changed", () => {
    if (!window.Fractals.data()) return;
    renderCalendar();
    refreshGuestDay();
    if (CLASSIC_STYLE && activeEditCell) refitZoomedDay();
  });

  // Coming back to the page shows what changed on the calendar meanwhile (and which waiting entries joined it), and reads
  // the linked calendars again when it's been 15 minutes
  // Looked at again (a home screen app back from the background), the calendar is checked again, with no login: its top
  // card says "Loading..." only when the answer takes longer than ICON_COPY_WAIT_MS, and "Viewing offline, may be out of
  // date" when none comes (followAnswer then asks again)
  let rechecking = false;
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !window.Fractals.data() || showingCopy || rechecking) return;
    rechecking = true;
    const slow = setTimeout(() => showCopy("loading"), ICON_COPY_WAIT_MS);
    const result = await ask("check");
    clearTimeout(slow);
    rechecking = false;
    followAnswer(Promise.resolve(result));
  });

  // Start: the key checks out (its calendar shows), or the page says why not
  (async () => {
    if (!/^[A-Za-z0-9_-]{43}$/.test(key)) {
      status.textContent = "This page opens from a Quick Calendar icon. Sign in, then make one in Settings' Home Screen Icons.";
      return;
    }
    // (What it showed last, while a slow answer is on its way or none can come: see WHAT AN ICON'S PAGE SHOWED LAST in
    // Process Budget.js)
    const copy = readIconCopy("quickcal", key);
    const asked = ask("check");
    const result = copy ? await Promise.race([asked, new Promise(done => setTimeout(() => done(null), ICON_COPY_WAIT_MS))]) : await asked;
    if (copy && (!result || result.status === 0)) {
      startShowing(fromAnswer(copy), copy.look);
      showCopy(result ? "offline" : "loading");
      followAnswer(result ? null : asked);
      return;
    }
    if (!result.ok || !result.data || !Array.isArray(result.data.fractals)) {
      if (result.status === 401) forgetIconCopy("quickcal", key);
      // (Held back by the API's caps against bot accounts, its words say why and when to try again: the icon still works)
      status.textContent = result.data && result.data.capped ? result.data.error : result.status === 401 || result.status === 429
        ? `${window.Fractals.problem(result, "This Quick Calendar link doesn't work anymore.")} Sign in, then make a new icon in Settings' Home Screen Icons.`
        : "Couldn't reach the server. Check your connection, then open this page again.";
      return;
    }
    if ("theme" in result.data) window.Themes?.fromIcon(result.data.theme, result.data.look); // (The theme its browser last sent it, or its own: Boot.js)
    startShowing(result.data, result.data.look);
  })();

  // The server's answer after the page showed what it had last (asked: on its way, or null to ask again): the calendar as
  // it is now, or "Viewing offline, may be out of date" until the device is back online, the page is looked at again, or
  // ICON_COPY_RETRY_MS has passed. A key that stopped working says so, as it would have at the start.
  function followAnswer(asked) {
    const again = () => {
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(timer);
      showCopy("loading");
      followAnswer(ask("check"));
    };
    const onVisible = () => { if (document.visibilityState === "visible") again(); };
    let timer = 0;
    const wait = () => {
      showCopy("offline");
      window.addEventListener("online", again);
      document.addEventListener("visibilitychange", onVisible);
      timer = setTimeout(again, ICON_COPY_RETRY_MS);
    };
    if (!asked) return wait();
    asked.then((result) => {
      if (result.ok && result.data && Array.isArray(result.data.fractals)) {
        if ("theme" in result.data) window.Themes?.fromIcon(result.data.theme, result.data.look);
        window.Fractals.took(result.data);
        window.Fractals.readLinked();
        showCopy("fresh");
        return;
      }
      if (result.status === 401) {
        forgetIconCopy("quickcal", key);
        document.getElementById("calendarCard").hidden = true;
        document.getElementById("quickCalendarControls").hidden = true;
        status.hidden = false;
        status.textContent = `${window.Fractals.problem(result, "This Quick Calendar link doesn't work anymore.")} Sign in, then make a new icon in Settings' Home Screen Icons.`;
        return;
      }
      wait();
    });
  }

  // The calendar shows (data: the answer as fromAnswer takes it; look: this icon's own)
  function startShowing(data, look) {
    window.Fractals.took(data);
    // (Its budget's linked Calendar Fractals: calendars shared from elsewhere, read through the key)
    window.Fractals.readLinked();
    status.hidden = true;
    // This icon's own look (a calendar until another is picked), in the links a phone reads when the page is added to its
    // home screen, and its Customize button
    window.QuickIcon?.wirePage({
      kind: "calendar",
      look,
      send: (picked) => window.Fractals.call("/api/quickcal/look", { key, look: picked }),
      kept: (saved) => keepIconLook("quickcal", key, saved)
    });
    document.getElementById("quickCalendarControls").hidden = false;
    document.getElementById("calendarCard").hidden = false;
    window.Fractals.wireShards();
    // (This device used the icon: on Home here, what it adds joins the calendar by itself)
    window.Fractals.rememberIcon(key);
    wireHeader();
    renderCalendar();
  }
})();
