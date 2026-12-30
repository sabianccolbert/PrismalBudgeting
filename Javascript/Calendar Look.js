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
    if (part.gone) window.Fractals.markGone(row, part);
    else {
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
      return { row, week, shape, days: Array.from({ length: 9 }, (_, day) => height(start + day - 1)) };
    }).filter(Boolean);
    rows.filter(row => !weeks.some(week => week.row === row)).forEach(row => row.querySelector(":scope > .water")?.remove());
    keepBalances(first.getTime(), known);
    moveWater(weeks, first.getTime());
  }

  // What each day holds as the weeks are drawn now, and as they were drawn before that, for how much a change landed with
  // (moneyOn, asked as its days are drawn: Budget UI.js daysDrawn)
  const SMALL_RANGE = 100; // (A budget that hardly goes up or down: a coffee's still a coffee in it)
  const held = { first: null, now: new Map(), before: null, range: SMALL_RANGE };
  function keepBalances(first, known) {
    const same = held.first === first;
    held.before = same ? held.now : null;
    held.first = first;
    held.now = known;
    const showing = Array.from({ length: CALENDAR_DAYS }, (_, day) => known.get(day)).filter(amount => typeof amount === "number");
    held.range = Math.max(SMALL_RANGE, Math.max(...showing) - Math.min(...showing));
  }
  // How much more (or less) a day itself (its place among the ones showing) brings in than it did when the weeks were last
  // drawn: In Bank after it less In Bank before it, now and then
  function moneyOn(day) {
    const own = (book) => (book.get(day) ?? 0) - (book.get(day - 1) ?? 0);
    return held.before && typeof held.now.get(day) === "number" ? Math.round((own(held.now) - own(held.before)) * 100) / 100 : 0;
  }

  // The edge of one week's water through its days' heights (from the day before the week's to the day after it's), going
  // from the middle of the first to the middle of the last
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

  // While it moves, smooth water is drawn through POINTS_A_DAY points on each stretch from one day's middle to the next
  // (the same curve, so it's the same line once it's still), and the other shapes through their days' middles.
  // Places are in days: 0 is the middle of the week's first day.
  const POINTS_A_DAY = 4;
  const SMOOTH = Array.from({ length: 8 * POINTS_A_DAY + 1 }, (_, point) => {
    const day = Math.min(7, Math.floor(point / POINTS_A_DAY));
    const t = point / POINTS_A_DAY - day;
    return { day, place: day - 1 + 1.5 * t * (1 - t) + t * t * t, share: t * t * (3 - 2 * t) };
  });
  const STRAIGHT = Array.from({ length: 9 }, (_, day) => ({ day, place: day - 1, share: 0 }));
  const pointsOf = (shape) => (shape ? STRAIGHT : SMOOTH);
  const levelsOf = (days, shape) => pointsOf(shape).map(({ day, share }) => days[day] + (share ? (days[day + 1] - days[day]) * share : 0));

  // A line through a week's points as they are now, each one's slope from the points beside it
  function movingEdge(heights) {
    const x = (at) => SMOOTH[at].place * 100 + 50;
    const slope = (at) => {
      const [a, b] = [Math.max(0, at - 1), Math.min(heights.length - 1, at + 1)];
      return (heights[b] - heights[a]) / (x(b) - x(a));
    };
    let edge = `M${x(0)} ${heights[0].toFixed(1)}`;
    for (let at = 1; at < heights.length; at++) {
      const third = (x(at) - x(at - 1)) / 3;
      edge += ` C${(x(at - 1) + third).toFixed(1)} ${(heights[at - 1] + slope(at - 1) * third).toFixed(1)} ${(x(at) - third).toFixed(1)} ${(heights[at] - slope(at) * third).toFixed(1)} ${x(at).toFixed(1)} ${heights[at].toFixed(1)}`;
    }
    return edge;
  }

  // The water on the page: its weeks ({ row, week (which of the five), svg, body, edge, shape, days (where it's going, by
  // day), from, to, now (its points' heights, less any waves), wait, ms (when each point starts, and how long it takes) }),
  // the first day showing, when its levels started moving, and the waves on it (each { start, ms, lift }).
  // opened: it has filled up, or is filling (which waits for the page to be in place)
  const water = { weeks: [], first: null, start: 0, waves: [], stop: null, opened: false };
  const EMPTY = 108;          // Under a week's bottom
  const DRY = 100;            // At its bottom, or under it
  const FILL_MS = 1000;       // From empty, as the page opens, each week a little after the one over it
  const LEVEL_MS = 700;       // To a new level
  const NOTCHES = 7;          // Digital's water clicks to its level in this many
  const CLICK_MS = 140;       // ...and its waves click along, once each of these

  function drawWeek(week, heights) {
    const edge = week.shape || heights === week.days ? waterEdge(heights, week.shape) : movingEdge(heights);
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
    if (!same) water.waves = [];
    water.weeks = weeks.map(({ row, week, shape, days }) => {
      const was = kept.get(row);
      const svg = was && was.svg.isConnected ? was : waterPicture(row);
      const to = levelsOf(days, shape);
      const from = opening || (same && !was) ? to.map(() => EMPTY) : same && was.shape === shape ? was.now : to;
      return { row, week, svg: svg.svg, body: svg.body, edge: svg.edge, shape, days, from, to, now: from, wait: to.map(() => (opening ? week * 90 : 0)), ms: to.map(() => (opening ? FILL_MS : LEVEL_MS)) };
    });
    if (!window.Moves.allowed()) {
      water.waves = [];
      water.opened = true;
      return water.weeks.forEach(week => { week.now = week.to; drawWeek(week, week.days); });
    }
    if (!opening) {
      pourAndDrain();
      return flow();
    }
    water.weeks.forEach(week => drawWeek(week, week.now));
    if (waiting) return;
    window.Moves.whenSettled(() => {
      water.opened = true;
      addWave(FILL_MS + 500, fillWave);
      water.start = performance.now();
      flow();
    });
  }

  // A day that went below $0 drains, slowly and then all at once. One with money again fills from the day before it: the
  // water comes in at its side, and goes on to the next.
  const DRAIN_MS = 620;
  const POUR_MS = 150; // Across one day
  function pourAndDrain() {
    let filled = 0;
    water.start = performance.now();
    for (const week of water.weeks) {
      let last = null;
      pointsOf(week.shape).forEach(({ place }, at) => {
        const [from, to] = [week.from[at], week.to[at]];
        const day = Math.round(place);
        if (from <= DRY && to > DRY) week.ms[at] = DRAIN_MS;
        else if (from > DRY && to <= DRY && place >= -0.5 && place < 6.5) {
          if (day !== last) filled++;
          last = day;
          week.wait[at] = Math.min(520, (filled - 1 + place - day + 0.5) * POUR_MS);
          week.ms[at] = 460;
        }
      });
    }
  }

  // Draws the weeks a frame at a time until they're at their heights and still (and on from there, when the device has
  // Always-Gentle Waves on)
  function flow() {
    water.stop?.();
    const began = performance.now();
    const moves = (week) => week.from.some((height, at) => Math.abs(height - week.to[at]) > 0.05);
    const ends = water.weeks.filter(moves).flatMap(week => week.wait.map((wait, at) => water.start + wait + week.ms[at]));
    const length = Math.max(0, ...ends, ...water.waves.map(wave => wave.start + wave.ms)) - began;
    const still = () => {
      water.waves = [];
      water.weeks.forEach(week => { week.now = week.from = week.to; });
      water.stop = null;
    };
    if (length <= 0) {
      still();
      water.weeks.forEach(week => drawWeek(week, week.days));
      return beGentle();
    }
    gentle.stop?.();
    water.weeks.forEach(week => week.svg.classList.add("isFlowing"));
    const stop = window.Moves.run(length, (done) => {
      if (done < 1) return drawFrame(performance.now());
      still();
      water.weeks.forEach(week => { week.svg.classList.remove("isFlowing"); if (!gentle.on) drawWeek(week, week.days); });
      beGentle();
    });
    // (Stopped partway, by a change that starts it again: it goes on from where it is)
    water.stop = () => {
      stop();
      water.weeks.forEach(week => week.svg.classList.remove("isFlowing"));
      water.stop = null;
    };
  }

  // Where the water is now: each point on its way to its level, with every wave on it
  function drawFrame(now) {
    const waves = water.waves.filter(wave => now >= wave.start && now < wave.start + wave.ms);
    const clicked = water.start + Math.floor((now - water.start) / CLICK_MS) * CLICK_MS;
    for (const week of water.weeks) {
      const time = week.shape === "steps" ? clicked : now;
      week.now = week.to.map((to, at) => {
        const from = week.from[at];
        const along = Math.max(0, Math.min(1, (time - water.start - week.wait[at]) / week.ms[at]));
        const share = week.shape === "steps" ? Math.floor(along * NOTCHES) / NOTCHES : from <= DRY && to > DRY ? along * along : window.Moves.easeOut(along);
        return from + (to - from) * share;
      });
      drawWeek(week, withWaves(week, waves, time));
    }
  }
  // (A dry day has no waves, and they're smaller where there's little water. Digital's go in steps.)
  function withWaves(week, waves, now) {
    return week.now.map((height, at) => {
      const deep = Math.max(0, Math.min(1, (DRY - height) / 8));
      if (!deep) return height;
      const place = pointsOf(week.shape)[at].place;
      let lift = gentle.on ? gentleLift(place, week.week, now) * Math.min(1, (now - gentle.since) / 1500) : 0;
      for (const wave of waves) lift += wave.lift(place, week.week, Math.max(0, now - wave.start) / 1000, height);
      if (week.shape === "steps") lift = Math.round(lift / 1.5) * 1.5;
      return Math.max(2, height - lift * deep);
    });
  }

  // ---------- Waves ----------
  // Each is lift(place (in days), week, seconds since it started, how high the water is there): how far up it has the water
  function addWave(ms, lift, start = performance.now()) {
    water.waves = [...water.waves, { start, ms, lift }].slice(-24);
  }

  // As it fills up: a swell that calms down
  const fillWave = (place, week, t) => 3.2 * Math.max(0, 1 - t / 1.5) * Math.sin(place * 1.25 + week * 0.9 - t * 9);

  // Rings from a spot (x: a place in days; down: in weeks, 1.5 being the middle of the second): every place starts to rock
  // as the first ring gets to it, less the farther it is, so the weeks over and under it get theirs a moment later.
  // size: how far up, out of a week's 100 (below 0: down first). quick: how many times a second it rocks.
  const RING_MS = 1000;
  const RING_FAR = 5.5; // How far a ring goes in a second, in days (or in half weeks, where the days are narrow)
  function ringFrom(x, down, size, { quick = 2.5, start = performance.now(), inward = false, measured = null } = {}) {
    // (A day's width and a week's height, asked for as it's first drawn, when the page is laid out)
    let sizes = measured;
    const away = (place, week, height) => {
      if (!sizes) sizes = boxSizes();
      return Math.hypot((place - x) * sizes.wide, (week + height / 100 - down) * sizes.tall) / sizes.unit;
    };
    // Undo's come in from around the day to it, and meet there
    if (inward) {
      addWave(720, (place, week, t, height) => {
        const far = away(place, week, height);
        const left = 4.5 * (1 - t / 0.6);
        if (left < 0) return -size * 0.8 * Math.exp(-far * far * 4) * Math.sin((t - 0.6) / 0.12 * Math.PI);
        const off = (far - left) / 0.7;
        return size * (0.35 + t) * Math.exp(-off * off) * Math.cos(off * 2.4);
      }, start);
      return;
    }
    addWave(RING_MS, (place, week, t, height) => {
      const far = away(place, week, height);
      const since = t - far / RING_FAR;
      if (since <= 0 || far > 5) return 0;
      return size * Math.pow(0.6, far) * Math.pow(Math.max(0, 1 - since / 0.95), 2) * (1 - t) * 1.6 * Math.sin(since * quick * 2 * Math.PI);
    }, start);
  }
  function boxSizes() {
    const box = water.weeks[0]?.row.getBoundingClientRect();
    const wide = (box?.width || 700) / 7;
    const tall = box?.height || 100;
    return { wide, tall, unit: Math.max(wide, tall * 0.5) };
  }

  // A wave that rolls from a day to the end of the calendar, the water going to its new level as it passes, which is what
  // the change does to In Bank. backward (Undo's): from the end back to the day, except onto dry days, which fill from the day before.
  const ROLL_MS = 520; // At most, to the calendar's end
  const ROLL_A_DAY = 40;
  function rollFrom(day, size, start, backward) {
    const last = CALENDAR_DAYS - 0.5;
    // (Slower over dry days that fill again, for the water to be seen coming in)
    const pours = water.weeks.some(week => week.now.some((height, at) => height > DRY && week.to[at] <= DRY));
    const each = Math.min(pours ? POUR_MS : ROLL_A_DAY, (pours ? ROLL_MS * 1.4 : ROLL_MS) / Math.max(1, last - day));
    water.start = start;
    for (const week of water.weeks) {
      week.from = week.now;
      pointsOf(week.shape).forEach(({ place }, at) => {
        const along = week.week * 7 + place;
        week.wait[at] = (backward && !pours ? Math.max(0, last - along) : Math.max(0, along - day)) * each;
        week.ms[at] = week.from[at] <= DRY && week.to[at] > DRY ? DRAIN_MS : 380;
      });
    }
    addWave((last - day) * each + 300, (place, week, t) => {
      const along = week * 7 + place;
      if (along < day) return 0;
      const back = backward && !pours;
      const front = back ? last - t * 1000 / each : day + t * 1000 / each;
      const off = (along - front) * (back ? -1 : 1) / 1.1;
      return size * (Math.exp(-off * off) - 0.4 * Math.exp(-Math.pow(off + 1.7, 2)));
    }, start);
  }

  // How big a splash some money makes: a coffee's hardly shows, and a paycheck's is a swell, next to what the days showing
  // go up and down by. A gain pushes the water up first, and a cost pulls it down. No money (a calendar entry): a small one.
  function splashSize(money) {
    if (!money) return 2.5;
    return Math.sign(money) * (2.5 + 11 * Math.sqrt(Math.min(1, Math.abs(money) / held.range)));
  }

  // Something landed on these days ({ at (its place among the ones showing), money (moneyOn as it was drawn), added (it's
  // new there: it falls in as a drop) }): the water rings out from each, and a wave goes on from the first. undone: Undo
  // took something back, so both go the other way, and nothing falls.
  const DROP_MS = 230;
  const DROPS_MOST = 5;
  function land(days, { undone = false } = {}) {
    if (!window.Moves.allowed() || water.weeks.length === 0 || days.length === 0) return;
    const now = performance.now();
    const drops = undone ? [] : days.filter(day => day.added).slice(0, DROPS_MOST).filter(({ at }) => dropInto(at));
    const start = now + (drops.length ? DROP_MS : 0);
    water.stop?.();
    const first = days.reduce((least, { at }) => Math.min(least, at), CALENDAR_DAYS - 1);
    const all = Math.round(days.reduce((sum, { money }) => sum + money, 0) * 100) / 100;
    if (all) rollFrom(first, splashSize(all) * 0.6, start, undone);
    for (const { at, money } of days.slice(0, 12)) {
      const week = water.weeks.find(one => one.week === Math.floor(at / 7));
      if (!week) continue;
      ringFrom(at % 7, week.week + week.days[at % 7 + 1] / 100, splashSize(money), { start, inward: undone });
    }
    flow();
  }

  // A drop falls into a day's water. (None for a dry day)
  function dropInto(at) {
    const week = water.weeks.find(one => one.week === Math.floor(at / 7));
    const height = week?.days[at % 7 + 1];
    if (!week || height > DRY) return false;
    const drop = el("span", "waterDrop");
    drop.setAttribute("aria-hidden", "true");
    drop.style.left = `${(at % 7 + 0.5) / 7 * 100}%`;
    drop.style.height = `${height}%`;
    week.svg.after(drop);
    const falling = window.Moves.play(drop, [{ transform: "translateY(-70%)", opacity: 0 }, { opacity: 0.75, offset: 0.35 }, { transform: "none", opacity: 0.75 }], { duration: DROP_MS, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" });
    const end = () => drop.remove();
    if (falling) falling.finished.then(end, end);
    else end();
    return true;
  }

  // A day tapped: rings go out from the finger, into the weeks over and under it
  function touch(event) {
    if (!window.Moves.allowed() || water.weeks.length === 0 || !water.opened || !event.clientX) return;
    const rows = water.weeks.map(week => ({ week: week.week, box: week.row.getBoundingClientRect() }));
    const on = rows.find(({ box }) => event.clientY >= box.top && event.clientY <= box.bottom);
    if (!on) return;
    const wide = on.box.width / 7;
    ringFrom((event.clientX - on.box.left) / wide - 0.5, on.week + (event.clientY - on.box.top) / on.box.height, 5, { quick: 3.6, measured: { wide, tall: on.box.height, unit: Math.max(wide, on.box.height * 0.5) } });
    flow();
  }

  // Other weeks slid in (step 1: from the right): their water leans the way it was going, and settles
  function slosh(step) {
    if (!window.Moves.allowed() || water.weeks.length === 0) return;
    addWave(950, (place, week, t) => -step * (place - 3) / 3.5 * 8 * Math.sin(t * 2 * Math.PI * 1.7) * Math.pow(Math.max(0, 1 - t / 0.95), 1.6));
    flow();
  }

  // Always-Gentle Waves (Settings' Reduced Motion card, off to start): the water never quite stops. Drawn every other frame,
  // and only while the calendar's on the screen.
  const gentle = { on: false, since: 0, stop: null, seen: false, watcher: null };
  const gentleLift = (place, week, now) => 1.5 * Math.sin(place * 1.1 + now / 850 + week * 1.7) + 0.9 * Math.sin(place * 2.3 - now / 610 + week);
  function beGentle() {
    const on = window.Moves.gentleWaves() && water.weeks.length > 0;
    gentle.stop?.();
    if (on && !gentle.on) gentle.since = performance.now(); // (They start from still)
    if (!on && gentle.on) water.weeks.forEach(week => drawWeek(week, week.days));
    gentle.on = on;
    if (!on) return;
    if (!gentle.watcher && typeof IntersectionObserver === "function") {
      gentle.watcher = new IntersectionObserver((seen) => {
        gentle.seen = seen.at(-1).isIntersecting;
        if (gentle.seen && !water.stop && !gentle.stop) beGentle();
      });
      gentle.watcher.observe(pageDayTable());
      return;
    }
    if (!gentle.seen && gentle.watcher) return;
    let frame = 0;
    let odd = false;
    const step = (now) => {
      if (!gentle.seen && gentle.watcher) return gentle.stop?.();
      if (!window.Moves.gentleWaves()) return beGentle();
      frame = requestAnimationFrame(step);
      odd = !odd;
      if (odd) drawFrame(now);
    };
    water.weeks.forEach(week => week.svg.classList.add("isFlowing"));
    frame = requestAnimationFrame(step);
    gentle.stop = () => {
      cancelAnimationFrame(frame);
      gentle.stop = null;
      water.weeks.forEach(week => week.svg.classList.remove("isFlowing"));
    };
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !water.stop) beGentle(); });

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
    glass.box.className = `dayGlass ${["isToday", "isNegative", "isMealShort", "isExpiring", "isReminded", "isUnsure"].filter(name => cell.classList.contains(name)).join(" ")}`;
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
    ["isMealShort", null, "The Pantry doesn't have enough for a meal"],
    ["isExpiring", null, "A food in the Pantry expires"],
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

  return { kindOf, marksKey, dress, drawWater, moneyOn, land, touch, slosh, showZoom, setZoom, zoomPicker, wireGlass, glassOn };
})();
