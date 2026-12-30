// What Ask Bob's tools read past the budget's own entries: the calendar, the Equity page's accounts, the Paycheck and
// Accrual Calculators, the business, the kitchen, the lists, Change Logs, what's set up, and a year's tax figures. It adds
// them to Budget.js's reader, and like it only calls the page's functions that read. A part whose script Bob's page doesn't
// have until a tool needs it (Ready.js) is null while it isn't there, and the tool says so.
//   const read = pagesReader(budgetReader(words), words);
// It imports nothing, for the same reason as Matcher.js.

export function pagesReader(read, { stem, oneOff, wordsOf }) {
  const { today, addDays, addMonths, dayOf, isoOf, cents, sum, later } = read, kept = new Map();
  const once = (key, make) => {
    if (!kept.has(key)) kept.set(key, make());
    return kept.get(key);
  };
  const alike = (a, b) => a === b || stem(a) === stem(b) || (a.length > 4 && b.length > 4 && oneOff(a, b));
  // The ones of a list a question names: those with the most of its words in their names, or [] when none has any. some: how
  // much of the words said has to be there (1 is all of them)
  function named(list, said, nameOf = (one) => one.name, some = 0) {
    const wanted = wordsOf(said).filter(word => !/^(a|an|the|my|our|of|for|to|in|on|at|and|is|s)$/.test(word));
    const found = list.map(one => { const words = wordsOf(nameOf(one)); return { one, hits: wanted.filter(word => words.some(other => alike(word, other))).length, words: words.length }; }).filter(one => one.hits && one.hits >= wanted.length * some);
    const most = Math.max(0, ...found.map(one => one.hits)), closest = Math.min(...found.filter(one => one.hits === most).map(one => one.words));
    return found.filter(one => one.hits === most && (most > 1 || one.words === closest || !some)).map(one => one.one);
  }

  // ---- The calendar ----

  // { first (how far back it's read here), between(from, to), time(minutes) }: a plan is { title, date, last, start and end
  // (minutes, or null all day), time ("9:00 AM", or ""), hours, place, notes, group (its Calendar Fractal), kind ("plan",
  // "meal", or "holiday"), shown (its fractal is checked), repeats }, in the days' order
  const calendar = () => once("calendar", () => {
    if (typeof Fractals === "undefined" || !Fractals.data()) return null;
    // (Older ones are packed away a month at a time, and asking for them would read them from the server)
    const first = addDays(today, -27), minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    const between = (from, to) => once(`plans ${+from} ${+to}`, () => Fractals.occurrencesBetween(isoOf(later(from, first)), isoOf(later(to, first))).map(({ event, day, last }) => {
      const timed = !event.allDay && !!event.startTime, start = timed ? minutes(event.startTime) : null, end = timed ? minutes(event.endTime) : null, date = dayOf(day), through = dayOf(last), fractal = String(event.fractal);
      return {
        title: event.title, date, last: through, start, end, time: timed ? Fractals.timeText(start) : "", until: timed ? Fractals.timeText(end) : "", hours: timed ? cents((read.daysBetween(date, through) * 1440 + end - start) / 60) : 0,
        place: event.location || "", notes: event.notes || "", group: Fractals.nameOf(event.fractal) || "", kind: fractal === Fractals.MEALS_ID ? "meal" : event.holiday ? "holiday" : "plan", shown: Fractals.isShown(event.fractal), repeats: !!event.repeat
      };
    }).sort((a, b) => a.date - b.date || (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title)));
    return { first, between };
  });

  // ---- The Equity page ----

  // Its accounts, in order: { name, ref, today (its balance: below $0 is owed), max (a card's limit, or null), interest (in
  // words, or ""), start, entries [{ date, change, title }], on(date) (its balance that day, back or ahead), earned(from, to)
  // (the interest in those days), reach({ extra, frequency }) (when it's paid off: { now, withExtra }, each { reached, interest }) }
  const equity = () => once("equity", () => {
    const rows = new Map(accountRows().map(one => [one.index, one.row]));
    return accountSummaries().map(one => {
      const added = [...one.entries, ...one.interestCredits, ...one.escrowPaid], on = (date) => (date <= today ? cents(one.start + sum(added.filter(entry => entry.date <= date), entry => entry.change)) : cents(read.projection(date).accountOn(one.index, date)));
      return {
        name: one.name, ref: one.name, index: one.index, today: one.today, max: accountMax(rows.get(one.index)), rate: one.interest?.rate || 0, interest: one.interest ? describeInterest(one.interest) : "", start: one.start, entries: one.entries, on,
        earned: (from, to) => sum(one.interestCredits.filter(entry => entry.date >= from && entry.date <= to), entry => entry.change),
        reach: (more = {}) => accountReach(one.index, read.projection(addMonths(today, 120)), more)
      };
    });
  });

  // ---- The calculators ----

  // The Paycheck Calculator: { used (it has worked one out), every (how often its pay comes: a PAY_FREQUENCIES key), count
  // (paychecks a year), often (in words), inputs (its boxes as they were left), crystals [{ name, values }], of(values) (a paycheck with those boxes over the
  // ones it has: { inputs, gross, taxes, net, overtime, premium }) }
  const pay = () => once("pay", () => {
    const inputs = readCalculatorInputs(), results = readCalculatorResults(), { every } = calculatorStore("paycheck"), choice = PAY_FREQUENCIES.find(one => one.key === every);
    const of = (values = {}) => { const boxes = { ...inputs, ...values }, done = computePaycheck(boxes); return { inputs: boxes, gross: done.grossPay, taxes: done.totalTaxes, net: done.netPay, overtime: done.otPay, premium: done.premPay }; };
    return { used: !!results || inputs.basePay > 0, every, count: choice.count, often: choice.label, inputs, of, crystals: calculatorStore("crystals").map(one => ({ name: one.name, values: one.values })), frequencies: PAY_FREQUENCIES.map(one => ({ key: one.key, count: one.count, often: one.label })) };
  });
  // The Accrual Calculator's gems: { name (or what it keeps, when it has none), ref, saves (what's saved, not owed), balance
  // (now: below $0 is owed), payment (its extra with it), often, target ($0 for what's owed, or null), rate, for (the account
  // it's about, or ""), to(target) and by(date) (growTo's: { reached, interest, paid, balance }) }
  const gems = () => once("gems", () => calculatorStore("gems").map(({ id, name, values }) => {
    const saves = gemSaves(values), account = values.account ? equity().find(one => cleanString(one.name) === cleanString(values.account)) : null, summary = account && accountSummaries().find(one => one.index === account.index);
    const balance = values.inBank ? read.inBankOn(today) : account ? account.today : saves ? (values.balance ?? 0) : -(values.owed ?? 0);
    const kept2 = summary?.interest, interest = kept2 ? { rate: kept2.rate, compound: kept2.compound, every: kept2.every, day: kept2.day, debt: kept2.debt } : (typeof values.rate === "number" && values.rate > 0 ? { rate: values.rate, compound: values.compound || "monthly", every: values.every || 1, day: values.day || today.getDate() } : null);
    const payment = cents((values.payment || 0) + (values.extra || 0)), frequency = values.frequency in PAYMENT_FREQUENCIES ? values.frequency : "monthly", apart = PAYMENT_FREQUENCIES[frequency];
    const options = { balance, interest, payment, frequency, first: apart ? addDays(today, apart) : addMonths(today, 1), from: today };
    return {
      name: name || describeDebt(values).slice(0, 2).join(", ") || "A gem", ref: id, saves, balance, payment, often: PAYMENT_CHOICES.find(one => one.value === frequency).label.toLowerCase(), target: saves ? values.target ?? null : 0, rate: interest?.rate || 0,
      for: values.inBank ? "In Bank" : account?.name || "", to: (target) => growTo({ ...options, target }), by: (date) => growTo({ ...options, until: date })
    };
  }));

  // ---- The business ----

  // Business Mode's figures: { on, between(from, to) (businessFigures, each entry's title as it's shown, with its key), owners
  // [{ id, name }], lines (each Schedule C line's name by its id), lineOf(title) }
  const business = () => once("business", () => ({
    on: businessOn(), between: (from, to) => once(`business ${+from} ${+to}`, () => { const found = businessFigures(from, to); return { ...found, entries: Object.fromEntries(Object.entries(found.entries).map(([id, list]) => [id, list.map(one => ({ ...one, title: capitalize(splitAccount(one.title).title || one.title), key: titleKey(one.title) }))])) }; }), owners: businessCategories().filter(one => String(one.id).startsWith("owner:")),
    lineOf: businessLineOf, lines: new Map(SCHEDULE_C_LINES.map(one => [one.id, one.name]))
  }));

  // ---- The kitchen and the lists ----

  // { recipes [{ name, notes, foods [{ name, amount (in words) }], can (the Pantry has enough), lacks (the foods it hasn't) }], pantry
  // [{ name, amount (0 once it's used up, null when it has none), words ("2 cups"), low, lowAt, dates (the days it expires,
  // soonest first) }], each food once, several of it (brands, sizes, days) together, covers(name, amount, unit) (Kitchen.js's), meals(from, to) [{ title, date, foods }],
  // short(date) (the foods the meals need more of by then: [{ name, date }]), expiring (the ones to buy again because of
  // their day: [names]), settings, and to plan with: first (the first day whose meals the Pantry still has to cover) and
  // after(date) (Kitchen.js stockAfter: what the calendar's meals through that day leave). A recipe's rows are its foods as
  // they're kept ([[name, amount, unit]]), and its ref is its id }
  const kitchen = () => once("kitchen", () => {
    if (typeof Kitchen === "undefined") return null;
    const foods = new Map();
    for (const row of Kitchen.data().pantry) if (row[0] && row[0] !== "-") foods.set(Kitchen.foodKey(row[0]), [...(foods.get(Kitchen.foodKey(row[0])) || []), row]);
    // (What's used up has no day that matters, unless all of it is)
    const together = ([key, rows]) => {
      const left = rows.filter(row => row[1] !== 0), days = [...new Set((left.length ? left : rows).map(row => row[3]).filter(Boolean))].map(day => createSafeMidnight(day, true));
      return { name: rows[0][0], key, amount: left.length === 0 ? 0 : left.some(row => row[1] === null) ? null : left[0][1], words: Kitchen.togetherWords(rows), low: Kitchen.isLow(rows[0]), lowAt: rows.find(row => typeof row[4] === "number")?.[4] ?? null, dates: days.sort((a, b) => a - b) };
    };
    return {
      recipes: Kitchen.recipesInOrder().map(one => ({ name: one.title, ref: one.id, notes: one.notes || "", rows: one.foods.map(food => [...food]), foods: one.foods.map(food => ({ name: food[0], amount: Kitchen.amountWords(food[1], food[2]) })), can: one.foods.length > 0 && Kitchen.canMake(one.foods), lacks: Kitchen.lacking(one.foods).map(food => food[0]) })),
      pantry: [...foods].map(together),
      keyOf: (name) => Kitchen.foodKey(name),
      covers: (name, amount, unit) => Kitchen.covers(name, amount, unit),
      meals: (from, to) => Kitchen.mealsBetween(isoOf(from), isoOf(to)).map(({ meal, day }) => ({ title: Kitchen.mealTitle(meal), date: dayOf(day), foods: Kitchen.mealFoods(meal).map(food => food[0]) })),
      short: (date) => [...Kitchen.shortFoods(isoOf(date)).values()].map(one => ({ name: one.name, date: dayOf(one.day) })),
      expiring: Kitchen.expiringToBuy().map(one => one.name),
      settings: Kitchen.settings(),
      first: dayOf(Kitchen.walkStart()),
      after: (date) => Kitchen.stockAfter(isoOf(date))
    };
  });
  // The Lists page's lists: [{ name, group, ref, items [{ title, date (or null), checked, repeats }], kitchen (the Shopping
  // list's, from the Pantry and the meals: [names]) }]. One that repeats waits for its day, as it does there
  const lists = () => once("lists", () => {
    const own = kitchen(), end = addDays(today, 0), needs = own ? [...(own.settings.listLow ? own.pantry.filter(one => one.low).map(one => one.name) : []), ...(own.settings.listMeals ? own.short(gridEndDate).map(one => one.name) : []), ...(own.settings.listExpiring ? own.expiring : [])] : [];
    return (typeof kitchenData !== "undefined" && kitchenData?.lists?.groups || []).flatMap(group => group.lists.map(one => ({
      name: one.name, group: group.name, ref: JSON.stringify([String(group.id), String(one.id), one.name]),
      items: one.items.map(item => ({ title: item.title, date: item.day ? createSafeMidnight(item.day, true) : null, checked: !!item.checked, repeats: !!item.repeat })).filter(item => !(item.repeats && item.date > end)),
      kitchen: group.id === LISTS_SHOPPING && one.id === LISTS_SHOPPING ? needs.filter((name, at) => needs.findIndex(other => own.keyOf(other) === own.keyOf(name)) === at) : []
    })));
  });

  // ---- What changed, and what's set up ----

  // Change Logs' rows, newest first: [{ date, time ("14:05"), action (without its emoji), details [words], by }]
  const changes = () => once("changes", () => (logsData || []).slice(1).filter(row => row && row[2]).map(row => {
    const [time = "", day = ""] = String(row[0]).split(" "), parts = day.split(/\D/).map(Number), order = dateFormat() === "ymd" ? [0, 1, 2] : dateFormat() === "dmy" ? [2, 1, 0] : [2, 0, 1];
    return { date: read.dateOf(parts[order[0]], parts[order[1]] - 1, parts[order[2]]), time, action: String(row[2]).replace(/^[^\p{L}\d]+/u, ""), details: logDetails(row), by: logAddedBy(row) };
  }).filter(one => !isNaN(one.date)));
  // { budget (the open one's name), shared, business, reminders [{ title, date, words ("1 day before") }], sheets, calendars
  // (how many of each are connected), goals, accounts, recurring }
  const setup = () => once("setup", () => ({
    budget: budgetInfo?.name || "", shared: budgetIsShared(), business: businessOn(), sheets: (sheetsData?.list || []).filter(one => one.on).length,
    reminders: [...[...remindedEntries().values()].map(one => ({ title: one.title, date: one.date, words: reminderWords(one.days) })), ...listReminders(addDays(today, 365)).map(one => ({ title: one.title, date: one.date, words: reminderWords([one.days]) }))].sort((a, b) => a.date - b.date)
  }));

  // ---- The site itself ----

  // { style ("modern" or "classic"), tabs (the pages beside Home, and Home, as this account picked them), business (whether
  // Business Mode is on, so its page is in the Menu), address(page) (its address, or "") }
  const site = () => once("site", () => ({
    style: typeof STYLE === "undefined" ? "modern" : STYLE, tabs: typeof BUDGET_TABS === "undefined" ? ["home", "recipes", "lists", "bob"] : [...BUDGET_TABS], business: businessOn(),
    address: (page) => (typeof PAGE_INFO === "undefined" ? "" : PAGE_INFO[page]?.href || "")
  }));

  // ---- A year's taxes ----

  // { year (the plan's: this year in December, else the last), now (this calendar year), years (the ones there are figures
  // for), figures(year), deadlines(year, state), links (the IRS's pages), page (the site's own), states { CA: { name, none } }, local (states with local income taxes),
  // dayIn("July 1", year),
  // stateIn(text) (the state a question names, by its name, its two letters in capitals, or a big city: its code, or null) }
  const CITIES = { CA: "los angeles|san francisco|san diego|san jose|sacramento|fresno|oakland", NY: "new york city|nyc|buffalo|rochester|brooklyn|the bronx|queens|manhattan", IL: "chicago", TX: "houston|dallas|austin|san antonio|fort worth|el paso", AZ: "phoenix|tucson", PA: "philadelphia|philly|pittsburgh", FL: "miami|orlando|tampa|jacksonville", OH: "cleveland|cincinnati", GA: "atlanta", MI: "detroit|grand rapids", WA: "seattle|spokane|tacoma", CO: "denver", MA: "boston", NV: "las vegas|vegas|reno", MD: "baltimore", MN: "minneapolis", WI: "milwaukee", LA: "new orleans", TN: "nashville|memphis", OK: "tulsa", NC: "charlotte|raleigh", IN: "indianapolis", UT: "salt lake", MO: "st\\.? louis", NE: "omaha", NM: "albuquerque", HI: "honolulu", AK: "anchorage", DC: "washington,? d\\.?c\\.?" };
  const taxes = () => once("taxes", () => {
    if (typeof Taxes === "undefined") return null;
    const years = Object.keys({ ...Taxes.YEARS, ...Taxes.AHEAD }).map(Number).sort(), now = today.getFullYear(), plan = today.getMonth() === 11 ? now : now - 1;
    const states = typeof Calendars === "undefined" ? {} : Object.fromEntries(Object.entries(Calendars.STATE_TABLES).map(([code, one]) => [code, { name: one.name, none: !!one.none }]));
    const stateIn = (text) => {
      const low = text.toLowerCase(), has = (words) => new RegExp(`(^|[^a-z])(${words})(?![a-z])`).test(low);
      const byName = Object.entries(states).filter(([, one]) => has(`${one.name.toLowerCase()}s?`)).sort((a, b) => b[1].name.length - a[1].name.length)[0]?.[0], city = Object.keys(CITIES).find(code => states[code] && has(CITIES[code]));
      return (city === "DC" ? city : byName) || city || Object.keys(states).find(code => new RegExp(`(^|[^A-Za-z])${code}(?![A-Za-z])`).test(text) && text !== text.toUpperCase()) || null;
    };
    // ("July 1", as that year's day)
    const dayIn = (words, year) => { const day = new Date(`${words}, ${year}`); return read.dateOf(day.getFullYear(), day.getMonth(), day.getDate()); };
    return {
      dayIn, now, years, year: Taxes.YEARS[plan] ? plan : Math.max(...Object.keys(Taxes.YEARS).map(Number)), figures: (year) => Taxes.figuresFor(year), deadlines: (year, state) => Taxes.deadlinesFor(year, state) || [], links: Taxes.LINKS,
      page: { name: "The Taxes Page", url: "/menu/taxes.html" }, states, stateIn, local: Taxes.LOCAL_TAX_STATES
    };
  });

  // How many times a month a "how often" comes to (Details.js's every): each paycheck by the paydays ahead
  const aMonth = (often) => (often.unit === "paycheck" ? read.paydays(addDays(today, 1), addMonths(today, 12)).length / 12 : (often.times || 1) * { day: 365.25 / 12, week: 365.25 / 84, month: 1, quarter: 1 / 3, year: 1 / 12 }[often.unit] / (often.every || 1));
  // The first ones of a list in words, and how many more there are ("Rent, Gym, and 3 more")
  const few = (items, most, each = (one) => one) => read.list([...items.slice(0, most).map(one => each(one)), ...(items.length > most ? [`${items.length - most} more`] : [])]);
  // Amounts without cents when there are none ("$16,100"): tax figures and a year's pay are said this way
  const whole = (amount) => (Number.isInteger(cents(amount)) ? `${amount < 0 ? "-" : ""}$${Math.abs(cents(amount)).toLocaleString("en-US")}` : read.money(amount));

  return Object.assign(read, { calendar, equity, pay, gems, business, kitchen, lists, changes, setup, site, taxes, named, alike, few, whole, aMonth });
}
