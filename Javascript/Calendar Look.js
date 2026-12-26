// Calendar Look: how the calendar's days look, on Home and the Quick Calendar page (window.CalendarLook). A day has its
// number and In Bank at the top, a mark for each kind of entry on it with how many there are (with their names, on a
// computer) or its entries themselves (Always Visible), and every line in full once the calendar is zoomed in. Under
// each week, In Bank is water: higher when there's more. Holding a day down magnifies it, and sliding from there reads
// the days beside it. What each day says comes from Process Budget.js (fillGuestDay) and Fractals.js; the day that's
// open is in Process Budget.js too (THE OPEN DAY).

window.CalendarLook = (() => {
  "use strict";

  // =====================================================================
  // #region A DAY'S MARKS
  // =====================================================================

  // A day's entries by kind, in the order their marks show: regular entries first, then transfers, then hidden ones
  const KINDS = ["cost", "gain", "regular", "asset", "putin", "tookout", "transferOut", "transferIn", "transfer", "hiddenDown", "hiddenUp", "hidden"];
  const MOST_MARKS = 6; // A day has room for this many marks; with more, one fewer, and how many are left
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const BUSINESS_KINDS = { asset: "asset", contribution: "putin", distribution: "tookout" };

  // An entry's kind: its refraction type, and which way its money goes ($0.00 goes neither way)
  function kindOf(read) {
    const business = typeof businessTypeOf === "function" ? businessTypeOf(read.sprite, read.title, read.amount) : null;
    if (business) return BUSINESS_KINDS[business];
    const way = Math.sign(Math.round(read.amount * 100));
    if (read.sprite.includes("✖")) return way < 0 ? "hiddenDown" : way > 0 ? "hiddenUp" : "hidden";
    if (read.sprite.includes("⭕")) return way < 0 ? "transferOut" : way > 0 ? "transferIn" : "transfer";
    return way < 0 ? "cost" : way > 0 ? "gain" : "regular";
  }

  // A day's entries, read from its lines: [{ read, line (its number on the day), kind, placeholder }]
  function entriesOn(text) {
    const found = [];
    String(text ?? "").split("\n").forEach((line, index) => {
      if (index === 0 || !line.trim()) return;
      const read = readLine(line);
      if (!read.blank && !read.system) found.push({ read, line: index, kind: kindOf(read), placeholder: isPlaceholder(read.sprite) });
    });
    return found;
  }

  const el = (tag, className, words) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (words !== undefined) node.textContent = words;
    return node;
  };

  const toneOf = (amount) => (Math.round(amount * 100) < 0 ? "negative" : Math.round(amount * 100) > 0 ? "positive" : "isZero");
  // (Whole dollars, where a phone's day has no room for the cents: thousands from $100,000, millions from $10,000,000)
  const wholeMoney = (amount) => {
    const size = Math.abs(amount);
    const words = size >= 100000000 ? `${Math.floor(size / 1000000)}M` : size >= 10000000 ? `${Math.floor(size / 100000) / 10}M` : size >= 100000 ? `${Math.floor(size / 1000)}K` : Math.floor(size);
    return `${amount < 0 ? "-" : ""}$${words}`;
  };

  // One kind of entry on a day: its mark, how many, their names, and what they add up to
  function kindRow(kind, entries) {
    const row = el("div", "dayMark");
    row.translate = false;
    const sure = entries.filter(entry => !entry.placeholder);
    const total = entries.reduce((sum, entry) => sum + entry.read.amount, 0);
    const tone = sure.length ? toneOf(total) : "isPlaceholder";
    const names = el("span", "markNames");
    entries.forEach((entry, index) => {
      if (index) names.append(", ");
      names.append(el("span", entry.placeholder ? "isPlaceholder" : "", entry.read.title));
    });
    row.append(window.Icons.mark(kind), el("span", `markCount ${tone}${entries.length === 1 ? " isOne" : ""}`, String(entries.length)), names, el("span", `markTotal ${tone}`, formatMoney(total)));
    if (entries.length === 1) row.dataset.line = entries[0].line;
    return row;
  }

  // One of the calendar's entries, or a meal: its mark in its calendar's color, its title, and when it starts
  function eventRow(part) {
    const meal = String(part.event.fractal) === window.Fractals.MEALS_ID;
    const row = el("div", `dayMark ${meal ? "isMeal" : "isEvent"}${part.gone ? " isGone" : ""}`);
    row.translate = false;
    const mark = window.Icons.mark(!meal ? "event" : window.Fractals.isShortMeal(part) ? "short" : "meal");
    if (!meal) mark.style.setProperty("--ink", window.Fractals.colorOf(part.event.fractal));
    const words = meal || part.whole ? part.event.title : `${part.event.title}, ${window.Fractals.timeText(part.start, true)}`;
    row.append(mark, el("span", "markNames", words));
    if (!part.gone) {
      row.dataset.event = part.event.id;
      row.dataset.day = part.zoneDay || part.day;
      if (part.event.ownDay) row.dataset.own = part.event.ownDay;
    }
    return row;
  }

  // A day's marks, all of them or the first few with how many entries are left
  function marksFor(date, text) {
    const shows = window.Fractals ? window.Fractals.view() : "budget";
    const rows = [];
    if (shows !== "calendar") {
      const entries = entriesOn(text);
      for (const kind of KINDS) {
        const some = entries.filter(entry => entry.kind === kind);
        if (some.length) rows.push({ row: kindRow(kind, some), count: some.length });
      }
    }
    if (window.Fractals && window.Fractals.data() && shows !== "budget") {
      for (const part of window.Fractals.eventsOn(date)) rows.push({ row: eventRow(part), count: 1 });
    }
    const box = el("div", "dayMarks");
    const shown = rows.length > MOST_MARKS ? MOST_MARKS - 1 : rows.length;
    const left = rows.slice(shown).reduce((sum, one) => sum + one.count, 0);
    box.append(...rows.slice(0, shown).map(one => one.row));
    if (left) {
      const more = el("div", "markMore", `+${left}`);
      more.append(el("span", "markNames", " more"));
      box.append(more);
    }
    return box;
  }

  // The top of a day: its number (its month too, on the first), a bell for a reminder, and In Bank at the end of it
  function topOf(date, balance) {
    const top = el("div", "dayTop");
    top.translate = false;
    const first = date.getDate() === 1;
    top.append(el("span", `dayNumber${first ? " isFirst" : ""}`, first ? `${MONTHS[date.getMonth()]} 1` : String(date.getDate())), window.Icons.mark("bell"));
    if (balance !== null) {
      const bank = el("span", "dayBank");
      // (The longest, like -$12345, are drawn closer on a phone: tide.css)
      const about = wholeMoney(balance);
      bank.append(el("span", "exact", formatMoney(balance)), el("span", about.length > 6 ? "about isLong" : "about", about));
      top.append(bank);
    }
    return top;
  }

  // What a day's In Bank is (or the picked account's balance), or null where there's none
  function balanceOn(date, text) {
    if (window.Fractals && window.Fractals.view() === "calendar") return null;
    const line = String(text ?? "").split("\n")[1];
    if (!line || !BudgetUI.isSystemLine(getParts(line)[0]) || isAfterCalendarLine(line)) return null;
    const account = typeof shownAccountName === "function" ? shownAccountName() : "";
    return account ? shownBalanceOn(date) : readInBank(text);
  }

  // Put a day's top and marks in its cell, before its lines (text: the day as it's shown)
  function dress(td, date, text) {
    const content = td.querySelector(".cell-content");
    if (!content) return;
    content.querySelectorAll(":scope > .dayTop, :scope > .dayMarks").forEach(node => node.remove());
    content.prepend(topOf(date, balanceOn(date, text)), marksFor(date, text));
  }

  //#endregion

  // =====================================================================
  // #region THE WATER
  // =====================================================================

  const SVG = "http://www.w3.org/2000/svg";
  // (A theme with sharp corners has straight water, or steps)
  const WATER_SHAPES = { digital: "steps", spooky: "straight", mechanical: "straight" };
  const NEAR_DAYS = 21; // A week's water is measured against this many days before it and after it
  let waterCount = 0;

  // Draw each week's water: how high it is on each day is between the least and the most In Bank there is in the weeks
  // around it, so a small budget's ups and downs show as well as a big one's. A day below $0 is dry, and so is one there's
  // nothing to know about. first: the first day showing. None while the calendar doesn't show the budget. It moves there
  // from where it was (moveWater), and fills up from empty as the page opens.
  function drawWater(first) {
    const table = pageDayTable();
    const rows = table ? [...table.tBodies[0].rows] : [];
    if (rows.length === 0 || !first || (window.Fractals && window.Fractals.view() === "calendar") || window.Fractals?.isQuick()) {
      water.stop?.();
      water.weeks = [];
      rows.forEach(row => row.querySelector(":scope > .water")?.remove());
      return;
    }
    const known = new Map();
    const balance = (offset) => {
      if (!known.has(offset)) {
        const date = addDays(first, offset);
        const day = budgetDayAt(date);
        known.set(offset, day && day.kind !== "blank" ? balanceOn(date, shownDayText(day.text, date)) : null);
      }
      return known.get(offset);
    };
    // (At its highest it's just under a day's marks, and the weeks are shorter over an open day)
    const room = activeEditCell ? 30 : 52;
    const theme = document.documentElement.dataset.theme;
    const shape = WATER_SHAPES[theme === "custom" ? "" : theme];
    const weeks = rows.map((row, week) => {
      const start = week * 7;
      const near = [];
      for (let day = start - NEAR_DAYS; day < start + 7 + NEAR_DAYS; day++) if (balance(day) !== null) near.push(balance(day));
      if (near.length === 0) return null;
      const most = Math.max(...near);
      const least = Math.max(0, Math.min(...near));
      const height = (day) => {
        const holds = balance(day);
        const up = holds === null || holds < 0 ? -6 : 8 + (most > least ? (holds - least) / (most - least) : most > 0 ? 0.5 : 0) * room;
        return 100 - up;
      };
      // (The day before the week through the day after it)
      return { row, shape, to: Array.from({ length: 9 }, (_, day) => height(start + day - 1)) };
    }).filter(Boolean);
    rows.filter(row => !weeks.some(week => week.row === row)).forEach(row => row.querySelector(":scope > .water")?.remove());
    moveWater(weeks, first.getTime());
  }

  // The edge of one week's water through its heights (from the day before the week's to the day after it's), going from the
  // middle of the first to the middle of the last
  function waterEdge(heights, shape) {
    const at = heights.map(height => height.toFixed(1));
    let edge = `M-50 ${at[0]}`;
    for (let day = 0; day <= 7; day++) {
      const before = at[day];
      const now = at[day + 1];
      const middle = day * 100;
      if (shape === "steps") edge += ` H${middle - 17} V${((heights[day] * 2 + heights[day + 1]) / 3).toFixed(1)} H${middle + 17} V${now} H${middle + 50}`;
      else if (shape === "straight") edge += ` L${middle + 50} ${now}`;
      else edge += ` C${middle} ${before} ${middle} ${now} ${middle + 50} ${now}`;
    }
    return edge;
  }

  // The water on the page: its weeks ({ row, svg, body, edge, shape, now (its heights as they're drawn), from, to }), the
  // first day showing, and the ripples on their way across it ({ at (a day's place among the 35), start })
  // opened: it has filled up, or is filling (which waits for the page to be in place)
  const water = { weeks: [], first: null, ripples: [], stop: null, opened: false };
  const EMPTY = 108;          // Under a week's bottom
  const FILL_MS = 1100;       // From empty, as the page opens, each week a little after the one over it
  const LEVEL_MS = 700;       // To a new level
  const RIPPLE_MS = 1000;
  const NOTCHES = 7;          // Digital's water clicks to its level in this many
  const RIPPLE_TALL = 9;      // How far a ripple lifts it where it starts, out of a week's 100

  function drawWeek(week, heights) {
    const edge = waterEdge(heights, week.shape);
    week.now = heights;
    week.body.setAttribute("d", `${edge} L750 112 L-50 112 Z`);
    week.edge.setAttribute("d", edge);
  }

  // The weeks' water goes to its new heights: from where it is while the same days show, from empty the first time, and
  // right away for other days (their weeks slide in with it: Calendar Page.js moveCalendar)
  function moveWater(weeks, first) {
    const opening = !water.opened;
    const waiting = opening && water.first !== null;
    const same = water.first === first;
    const kept = new Map(water.weeks.map(week => [week.row, week]));
    water.stop?.();
    water.first = first;
    if (!same) water.ripples = [];
    water.weeks = weeks.map(({ row, shape, to }) => {
      const was = kept.get(row);
      const svg = was && was.svg.isConnected ? was : waterPicture(row);
      const from = opening || (same && !was) ? to.map(() => EMPTY) : same && was.shape === shape ? was.now : to;
      return { ...svg, row, shape, from, to, now: from };
    });
    if (!window.Moves.allowed()) {
      water.ripples = [];
      water.opened = true;
      return water.weeks.forEach(week => drawWeek(week, week.to));
    }
    water.weeks.forEach(week => drawWeek(week, week.from));
    if (!opening) flow(LEVEL_MS);
    else if (!waiting) window.Moves.whenSettled(() => { water.opened = true; flow(FILL_MS, 90); });
  }

  // Draws the weeks a frame at a time until they're at their heights and still. later: how long after the week over it each
  // one starts.
  function flow(ms, later = 0) {
    water.stop?.();
    const start = performance.now();
    const ripplesOver = Math.max(0, ...water.ripples.map(ripple => ripple.start + RIPPLE_MS - start));
    const moving = water.weeks.filter((week, at) => week.from.some((height, day) => Math.abs(height - week.to[day]) > 0.05) || water.ripples.some(ripple => Math.abs(ripple.at - at * 7 - 3) < 8));
    if (moving.length === 0) return;
    const length = Math.max(ms + later * (water.weeks.length - 1), ripplesOver);
    moving.forEach(week => week.svg.classList.add("isFlowing"));
    const still = () => {
      moving.forEach(week => { week.svg.classList.remove("isFlowing"); week.from = week.to; });
      water.stop = null;
    };
    const stop = window.Moves.run(length, (done) => {
      const now = performance.now();
      if (done === 1) water.ripples = [];
      for (const week of moving) {
        const at = water.weeks.indexOf(week);
        const along = Math.max(0, Math.min(1, (done * length - at * later) / ms));
        const share = week.shape === "steps" ? Math.floor(along * NOTCHES) / NOTCHES : window.Moves.easeOut(along);
        drawWeek(week, done === 1 ? week.to : week.to.map((to, day) => week.from[day] + (to - week.from[day]) * share + rippleOn(at * 7 + day - 1, to, now)));
      }
      if (done === 1) still();
    });
    // (Stopped partway, by a change that starts it again: it goes on from where it is)
    water.stop = () => { stop(); still(); };
  }

  // How far the ripples lift (or lower) the water on a day: most where one started, later and less on the days beside it. A
  // dry day has none.
  function rippleOn(day, height, now) {
    if (height > 100) return 0;
    let lift = 0;
    for (const { at, start } of water.ripples) {
      const away = Math.abs(day - at);
      const along = (now - start) / RIPPLE_MS - away * 0.07;
      if (away < 5 && along > 0 && along < 1) lift += RIPPLE_TALL * Math.pow(0.55, away) * Math.pow(1 - along, 2) * Math.sin(along * Math.PI * 5);
    }
    return lift;
  }

  // Something landed on these days (their places among the 35): the water ripples out from each
  function ripple(days) {
    if (!window.Moves.allowed() || water.weeks.length === 0 || days.length === 0) return;
    const start = performance.now();
    water.stop?.();
    water.ripples = [...water.ripples.filter(one => start - one.start < RIPPLE_MS), ...days.map(at => ({ at, start }))].slice(-35);
    water.weeks.forEach(week => { week.from = week.now; });
    flow(LEVEL_MS);
  }

  // A week's water, put under its days: the water, and its edge
  function waterPicture(row) {
    const make = (name, attributes) => {
      const node = document.createElementNS(SVG, name);
      for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
      return node;
    };
    const id = `waterDepth${++waterCount % 1000}`;
    const svg = make("svg", { class: "water", "aria-hidden": "true", viewBox: "0 0 700 100", preserveAspectRatio: "none" });
    const depth = make("linearGradient", { id, x2: "0", y2: "1" });
    depth.append(make("stop", { class: "shallow" }), make("stop", { class: "bottom", offset: "1" }));
    const defs = make("defs", {});
    defs.append(depth);
    const body = make("path", { fill: `url(#${id})` });
    const edge = make("path", { class: "waterEdge" });
    svg.append(defs, body, edge);
    row.querySelector(":scope > .water")?.remove();
    row.prepend(svg);
    return { svg, body, edge };
  }

  //#endregion

  // =====================================================================
  // #region ZOOM, AND THE MAGNIFYING GLASS
  // =====================================================================

  // Always Visible: all the way out, the days show their entries in place of their marks. Kept on this device for Home and
  // the Quick Calendar page alike (Layout.js DEVICE_SETTINGS).
  const ALWAYS_VISIBLE_KEY = "prismal_always_visible";
  const alwaysVisible = () => {
    try { return localStorage.getItem(ALWAYS_VISIBLE_KEY) === "1"; } catch (e) { return false; }
  };
  // Its switch: in Home's View window, and over a Quick Calendar icon's calendar
  function wireAlwaysVisible() {
    const toggle = document.getElementById("alwaysVisible");
    if (!toggle) return;
    toggle.checked = alwaysVisible();
    toggle.addEventListener("change", () => {
      try {
        if (toggle.checked) localStorage.setItem(ALWAYS_VISIBLE_KEY, "1");
        else localStorage.removeItem(ALWAYS_VISIBLE_KEY);
      } catch (e) {}
      showZoom();
    });
    // (Switched in another tab)
    window.addEventListener("storage", (event) => {
      if (event.key !== ALWAYS_VISIBLE_KEY) return;
      toggle.checked = alwaysVisible();
      showZoom();
    });
  }

  // How close the calendar is: 0 all the way out (marks), 1 or 2 closer (every line). Pinched in, it shows every line too.
  let zoom = 0;
  function showZoom() {
    const card = document.getElementById("calendarCard");
    if (!card) return;
    card.classList.toggle("isZoomed", zoom > 0);
    card.classList.toggle("isZoomedMost", zoom > 1);
    const pinched = (window.visualViewport?.scale ?? 1) > 1.08;
    card.classList.toggle("isPinched", zoom === 0 && pinched);
    card.classList.toggle("isScreenPinched", pinched);
    // (Always Visible shows the days as they are pinched in)
    card.classList.toggle("showsEntries", alwaysVisible());
    card.classList.toggle("showsLines", zoom === 0 && (pinched || alwaysVisible()));
    // (The screen can be pinched before Process Budget.js, which has the open day, is in)
    card.classList.toggle("hasOpenDay", typeof activeEditCell !== "undefined" && !!activeEditCell);
  }
  function setZoom(level) {
    zoom = Math.max(0, Math.min(2, Number(level) || 0));
    showZoom();
  }
  window.visualViewport?.addEventListener("resize", showZoom);
  wireAlwaysVisible();
  showZoom();

  // Zoom's choices, for the View window
  function zoomPicker() {
    return BudgetUI.segmented([{ key: "0", label: "All Out" }, { key: "1", label: "Closer" }, { key: "2", label: "Closest" }], String(zoom), setZoom).el;
  }

  // A day held down shows in a magnifying glass, every line of it, and sliding from there shows each day under the finger
  // or the mouse. A touch waits longer than the mouse, so a tap or a scroll never starts it. Zoomed in, the lines show
  // already, and holding one opens its quick menu instead (Budget UI.js).
  const HOLD_MS = { mouse: 160, touch: 380 };
  const HOLD_SLOP = 10;
  const glass = { timer: 0, box: null, cell: null, over: 0, touch: null };
  const showsMarks = () => !document.querySelector("#calendarCard:is(.isZoomed, .isPinched, .isListMode)");

  function moveGlass(cell) {
    if (!glass.box) {
      glass.box = el("div", "dayGlass");
      glass.box.setAttribute("aria-hidden", "true");
      document.body.append(glass.box);
    }
    if (glass.cell === cell) return;
    glass.cell = cell;
    glass.box.className = `dayGlass ${["isToday", "isNegative", "isMealShort", "isReminded", "isUnsure"].filter(name => cell.classList.contains(name)).join(" ")}`;
    const lines = [...cell.querySelector(".cell-content").children].filter(node => !node.matches(".dayTop, .dayMarks")).map(node => node.cloneNode(true));
    glass.box.replaceChildren(...lines);
    const area = cell.getBoundingClientRect();
    const width = Math.min(Math.max(area.width * 2, 250), window.innerWidth - 16);
    glass.box.style.width = `${width}px`;
    glass.box.style.minHeight = `${Math.min(area.height * 1.6, 260)}px`;
    const left = Math.max(8, Math.min(area.left + area.width / 2 - width / 2, window.innerWidth - width - 8));
    // (Over the finger, or right on the day under the mouse)
    const top = glass.touch ? area.top - glass.box.offsetHeight - 12 : area.top + area.height / 2 - glass.box.offsetHeight / 2;
    glass.box.style.left = `${left}px`;
    glass.box.style.top = `${Math.max(8, Math.min(top, window.innerHeight - glass.box.offsetHeight - 8))}px`;
  }

  function dropGlass() {
    clearTimeout(glass.timer);
    if (!glass.box) return;
    glass.box.remove();
    glass.box = glass.cell = null;
    glass.over = Date.now() + 80; // (The click that comes with letting go isn't a tap on the day)
  }
  const glassOn = () => !!glass.box || Date.now() < glass.over;

  function wireGlass(table) {
    table.addEventListener("pointerdown", (event) => {
      const cell = event.target.closest("td");
      if (!cell || event.button !== 0 || !event.isPrimary || BudgetUI.datePickActive() || !showsMarks()) return;
      if (event.pointerType === "mouse") event.preventDefault(); // (Sliding doesn't select the days' words)
      else window.takeHold(event); // (The hold is the glass's, not the calendar's Share: Layout.js)
      glass.touch = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
      clearTimeout(glass.timer);
      glass.timer = setTimeout(() => moveGlass(cell), glass.touch ? HOLD_MS.touch : HOLD_MS.mouse);
    });
    table.addEventListener("touchmove", (event) => { if (glass.box && event.cancelable) event.preventDefault(); }, { passive: false });
    table.addEventListener("contextmenu", (event) => { if (glass.box) event.preventDefault(); });
  }
  document.addEventListener("pointermove", (event) => {
    if (glass.touch && !glass.box && Math.hypot(event.clientX - glass.touch.x, event.clientY - glass.touch.y) > HOLD_SLOP) clearTimeout(glass.timer);
    if (!glass.box) return;
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest(".elastic-table:not(.guestDays) td");
    if (cell) moveGlass(cell);
  }, { passive: true });
  document.addEventListener("pointerup", dropGlass);
  document.addEventListener("pointercancel", () => { if (!glass.touch || !glass.box) dropGlass(); });
  document.addEventListener("touchend", dropGlass, { passive: true });
  document.addEventListener("touchcancel", dropGlass, { passive: true });
  window.addEventListener("blur", dropGlass);

  //#endregion

  // =====================================================================
  // #region WHAT THE MARKS MEAN
  // =====================================================================

  // Each mark, and each thing a day's colors say, beside what it looks like, for the View window
  const MARK_WORDS = [
    [["cost", "gain"], "Regular: a cost, or a gain"],
    [["transferOut", "transferIn"], "Transfer, between your own accounts: out of In Bank, or into it"],
    [["hiddenDown", "hiddenUp"], "Hidden: a cost or a gain that leaves In Bank alone"],
    [["event"], "A calendar entry, in its calendar's color"],
    [["meal"], "A meal"],
    [["short"], "A meal the Pantry is short for"],
    [["repeat"], "From a recurring entry (on an open day)"],
    [["sheet"], "From a connected spreadsheet or calendar (on an open day)"],
    [["bank"], "In Bank at the end of the day (zoomed in)"],
    [["costs", "gains"], "The day's costs and gains added up"],
    [["transfers"], "The day's transfers added up"]
  ];
  const BUSINESS_WORDS = [[["asset"], "An asset the business keeps"], [["putin", "tookout"], "An owner's Contribution, or Distribution"]];
  const DAY_WORDS = [
    ["isToday", () => el("b", "", "9"), "Today, in the theme's color"],
    ["isReminded", () => window.Icons.mark("bell"), "A reminder, until you've seen it"],
    ["isNegative", null, "The day ends below $0"],
    ["isMealShort", null, "The Pantry is short for a meal"],
    ["isUnsure", null, "A placeholder: expected, not known yet"]
  ];
  function marksKey() {
    const key = el("dl", "marksList");
    const row = (faces, words) => {
      const pair = el("div");
      const face = el("dt");
      face.append(...faces);
      pair.append(face, el("dd", "", words));
      key.append(pair);
    };
    const business = typeof businessOn === "function" && businessOn() ? BUSINESS_WORDS : [];
    for (const [kinds, words] of [...MARK_WORDS.slice(0, 3), ...business, ...MARK_WORDS.slice(3)]) row(kinds.map(kind => window.Icons.mark(kind)), words);
    row([window.Icons.mark("cost"), el("span", "markCount negative", "2")], "The little number is how many");
    for (const [look, face, words] of DAY_WORDS) {
      const day = el("span", `dayKey ${look}`);
      if (face) day.append(face());
      row([day], words);
    }
    row([el("span", "waterKey")], "In Bank: higher when there's more, next to the few weeks around it");
    return key;
  }

  //#endregion

  return { kindOf, marksKey, dress, drawWater, ripple, showZoom, setZoom, zoomPicker, wireGlass, glassOn };
})();
