// What Ask Bob's tools read, and how they say it. A tool never touches the page: everything it knows comes from the reader
// made here, which only calls the page's own functions that read (Process Budget.js and Bob Page.js, so it's for Bob's page).
// It changes nothing, saves nothing, and sends nothing.
//   const read = budgetReader({ stem, oneOff, wordsOf });   (Matcher.js's), a new one for each question
//   run(details, { way, asked, read, named, found })        a tool (Bob Tools/), with what Details.js found in the question
//                                                           and what Ready.js brought for it, with found.last, the card's:
//                                                           the last answer's { asked, way, tools }. (Pages.js adds the other
//                                                           pages)
// A tool has sections, so nobody gets all of it at once: each way of asking it (index.json), and a way with a lot in it has
// smaller ones of its own. named(list) gives the ones a question names (Matcher.js sectionsNamed), or the one a button did.
// A tool answers with { understood, text, cards, offers, figures, recipes, plan, share, ask, links, show, suggest, fresh }:
//   understood  what he took the question to mean, with the days he used
//   text        six lines at most: what was asked first, then what's near it
//   cards       up to three: { type, ref } is one of Snapshot's, { type: "entries", title, entries } a list of entries, and
//               { type: "rows", title, rows: [{ name, amount, note }] } a list of figures (amount may be null, or words, like
//               "1/2 cup"), and { type: "steps", title, steps } how to do something, in order
//   offers      the sections next to it, up to four, each a button: [{ says, way, section, asks }] (says: the button's words;
//               way: any tool's; section: one of the way's own, if any; asks: the question it stands for, read like any other)
//   figures     the numbers in it, for a follow-up and for the tests
//   recipes     recipes in it the person could keep: [{ title, foods [[name, amount, unit]], notes, about }]. The card has Add
//               To My Recipes for them (Kitchen UI.js), and only what's picked and saved there goes in their budget
//   plan        a plan of meals to look over (Bob Tools/Recipes/Kitchen.js says what's in one): the card has Look It Over
//   share       { id }: a recipe to share with him, one of theirs, or "" to pick one there: the card has Share A Recipe, and
//               only that window's Send sends it
//   ask         with what there is to say, the one thing that's missing: { says }
//   links       pages of the site, or official ones, that have more: [{ name, url }]
//   show        what Show Me opens: { page, url, kind ("part", "how", or "tour"), id }, one of Reference.js's SITE (Show.js
//               finds it on the page, a step at a time)
//   suggest     true when there's nothing he can do with it yet: the card has Suggest This, with what was asked
//   fresh       true when the conversation starts over
// It imports nothing, for the same reason as Matcher.js.

export function budgetReader({ stem, oneOff, wordsOf }) {
  const kept = new Map();
  // (Each thing is worked out once for a question, however many of a tool's lines need it)
  const once = (key, make) => {
    if (!kept.has(key)) kept.set(key, make());
    return kept.get(key);
  };
  const cents = (amount) => Math.round(amount * 100) / 100;
  const sum = (list, each = (one) => one.amount) => cents(list.reduce((total, one) => total + each(one), 0));
  const shared = sharedFigures();
  const oldest = () => once("oldest", () => oldestHistoryDay() || gridStartDate);
  const dayOf = (text) => { const [year, month, day] = text.split("-").map(Number); return new Date(year, month - 1, day); };
  const earlier = (one, other) => (one < other ? one : other);
  const later = (one, other) => (one > other ? one : other);

  // ---- The entries ----

  // Every entry from one day through another, oldest first, two years ahead at most: { date, title (as it's written, its
  // account left off), key (its title as it's compared), amount, type ("regular", "hidden", or "transfer"), account and
  // from (its Equity accounts, or ""), recurring, sheet, wait (a placeholder), wave (its wavelength's id, or "none") }
  const TYPES = new Map([["\u2716\uFE0F", "hidden"], ["\u2B55\uFE0F", "transfer"]]);
  function entries(from, to) {
    return once(`entries ${+from} ${+to}`, () => {
      const found = [];
      eachEntryBetween(from, to, (date, text) => {
        const line = readLine(text);
        if (line.blank || line.system || (!line.title && !line.amount)) return;
        const { title, account, from: source } = splitAccount(line.title), mark = entryMark(line.sprite);
        found.push({
          date, title: capitalize(title || account), key: line.titleClean, amount: line.amount, type: TYPES.get(getSpecialType(line.sprite)) || "regular", account, from: source || "",
          recurring: mark === RECURRING_MARK, sheet: mark === SHEET_MARK, wait: isPlaceholder(line.sprite), get wave() { return entryWavelength(date, line.title, line.sprite); }
        });
      });
      return found.sort((a, b) => a.date - b.date);
    });
  }
  // What a list of entries comes to. A transfer is neither spending nor income (the budget's own rule for Costs and Gains)
  function totals(list) {
    const costs = list.filter(one => one.type !== "transfer" && one.amount < 0), gains = list.filter(one => one.type !== "transfer" && one.amount > 0);
    return { costs, gains, moves: list.filter(one => one.type === "transfer" && one.amount), spent: -sum(costs) || 0, got: sum(gains), kept: cents(sum(gains) + sum(costs)) };
  }
  // Entries added up by title, the most first: [{ name, key, amount (above $0), count, last }]
  function byTitle(list) {
    const found = new Map();
    for (const one of list) {
      const known = found.get(one.key) || { name: one.title, key: one.key, amount: 0, count: 0, last: one.date };
      found.set(one.key, { ...known, amount: known.amount + Math.abs(one.amount), count: known.count + 1, last: one.date });
    }
    return [...found.values()].map(one => ({ ...one, amount: cents(one.amount) })).sort((a, b) => b.amount - a.amount);
  }

  // ---- What a question names ----

  const SMALL = new Set("a an the of and or my our for to at in on from with by".split(" "));
  const alike = (a, b) => a === b || stem(a) === stem(b) || (a.length > 4 && b.length > 4 && oneOff(a, b));
  const listed = (text) => wordsOf(text).filter(word => !SMALL.has(word));
  const has = (title, wanted) => { const words = wordsOf(title); return wanted.every(one => words.some(word => alike(one, word))); };
  // Words that are the asking itself, unless they're a whole title in the budget ("what day do I spend the most", "am I on pace",
  // "new", "left", "check"), so "my new roof goal" is about a roof, and "payments" isn't about Car Payment
  const ASKING = new Set(("day days week weeks weekly weekend weekends weekday weekdays month months monthly year years yearly time times date dates morning evening afternoon tonight today season holiday holidays paydays "
    + "pace rate track tracks tracked tracking tracker trackers row rows chart graph category categories group groups type types kind kinds title titles label name named list listed listing sheet entry entries item items record records recorded log logged post posted pending cleared clear clears "
    + "goal goals limit limits cap cutoff fund funds progress status share percent percentage part portion pie split splits breakdown rundown overview summary picture wavelength wavelengths spectrum tally tallied total totals running number numbers figure figures count counts counting counted size lot lots much bit way ways room wiggle "
    + "price prices priced pricey priciest cheap cheaper cheapest expensive costly costliest dearest refund refunds income incomes earning earnings deposit deposits deposited gain gains cost costs expense expenses bill bills payment payments charge charges fee fees transfer transfers withdrawal withdrawals purchase purchases transaction transactions spender spending spendings spend spent money cash funds "
    + "account accounts checking bank balance balances available negative negatives zero overdraft overdrafts overdraw overdrawn overdrawing broke empty crash bottom bottoms rock red short tight survive "
    + "low lower lowest high higher highest max maximum minimum most least worst best good bad better worse great point points spot peak drop drops dropped dropping dip dips dipped dipping swing swings jump jumped spike spikes shift shifted move moved change changes changed changing difference different double doubled duplicate duplicates twice single weird odd strange unusual unexpected random ordinary wrong off messed "
    + "usual usually normal normally typical typically average regular standard roughly estimate estimated project projected projecting projection projections forecast forecasted predict predicted prediction future rough fair reasonable sensible decent realistic realistically safe safely free extra additional little tiny small big bigger biggest huge large larger largest new newer newest old older oldest recent real actual actually true exact exactly right current own whole full entire separate manual automatic auto side save saves saved saving "
    + "left leftover leftovers remaining remain remains rest over under above below back out in up down away aside together set sets putting put adding add added adds use used using take takes taken taking took bring brings brought come comes came coming go goes went gone going head headed heading horizon hit hits hitting reach reached reaching land landed lands touch touching stay stays staying start starts started end ends ended stop stopped stopping cut cutting break breaks "
    + "soon later already still once always often ahead behind due upcoming scheduled slated planned plan plans planning expect expected expecting repeat repeats repeating recurring recur renew renews renewing renewed subscribed every "
    + "enough close closer closest near sure afford handle manage grab allowance budget budgets budgeting budgeted finances thing things something anything everything nothing someone place places stuff else other others another same reason reasons cause caused explain happening help idea ideas suggestion fast faster fastest quick quickly slow soonest sooner "
    + "look looks looking seem seems seen seeing notice noticed think thinking thought remember forgot forget figure figured understand wonder wondering curious decide display update showing check checks checked checking hello hey ugh oh man oops btw ok okay yes no because since while instead "
    + "mind deal tab haul chunk supposed case sitting habit habits line straight half pretty eat eats ate eating seriously especially including honest honestly doing").split(" "));
  // How a thing is named in a question: after a word like "on", or whole on its own
  const NAMING = /(^|\b(on|for|at|from|to|toward|towards|with|of|in|into|via|called|named|buy|bought|buying|pay|paid|paying|get|got|find|search|about|my|our|their|his|her|the|that|this|those|these|every|each|any|another|is|are|was|were|has|did|does|whats|what's|and|or|than|versus|vs|over|cancel|canceled|cancelled|stop|except|without|besides|counting|including|minus)|")\s*$/;
  // Kinds of entry a word can mean, when no title has it. (Subscriptions and bills are the recurring costs)
  const KINDS = [
    [/^transfers?$/, (one) => one.type === "transfer"], [/^hidden$/, (one) => one.type === "hidden", null, /\bhidden (entry|entries|ones?|type)\b|\b(on|as|are|is) hidden\b(?! \w)/i], [/^regular$/, (one) => one.type === "regular", null, /\bregular (entry|entries|ones?|type)\b|\b(on|as) regular\b(?! \w)/i],
    [/^(monthly |recurring |my )?(subscriptions?|memberships?|bills?|recurring( (entry|entries|costs?|expenses?|charges?|payments?))?|(entry|entries|costs?|expenses?|charges?|payments?))$/, (one) => one.recurring && one.amount < 0 && one.type !== "transfer", /subscription|membership|bill|recurring/]
  ];

  // What the words of a question stand for in this budget: { label, things, missing }. Each thing has a label and test(entry):
  // whether an entry is one of it. A word can be a wavelength, a kind of entry, one of the tracker's rows (its titles, and any
  // with the word in them), an Equity account, or titles. missing: the words that name something, and nothing here has
  function about({ text = "", words: named0 = [], names = [], out = [] }) {
    // ("Bills" and "subscriptions" alone are often only the asking, so they count when the question is about them)
    const kinds = text.toLowerCase().match(/\b(?:on|for|to|toward|in|of)\s+(?:(?:my|our|all|the|recurring|monthly)\s+)*(bills|subscriptions|memberships)\b/), words = kinds && !named0.some(word => word.includes(kinds[1].slice(0, -1))) ? [...named0, kinds[1]] : named0;
    const titles = once("titles", () => new Map([...entries(oldest(), addMonths(today, 12)).flatMap(one => [[one.key, one.title], [one.account && cleanString(one.account), one.account]]), ...recurring().map(one => [one.key, one.title])].filter(([key]) => key)));
    const thingOf = (said) => {
      const wanted = listed(said), clean = cleanString(said), kind = KINDS.find(([pattern, , needs, around]) => pattern.test(said) && (!needs || needs.test(said)) && (!around || around.test(text)));
      if (!wanted.length) return null;
      // ("The car's been..." is about the car)
      if (/'s$/.test(said) && !titles.has(clean)) return thingOf(said.slice(0, -2));
      if (kind && !(kind[2] && titles.has(clean))) return { label: kind[2] ? "Recurring Bills" : capitalize(said), kind: kind[2] ? "recurring" : "type", test: kind[1] };
      const named = names.find(one => one.whole && cleanString(one.name) === clean)?.kind;
      const wave = waves().find(one => cleanString(one.name) === clean);
      if (wave && (named === "wavelength" || !titles.has(clean))) return { label: wave.name, kind: "wave", id: wave.id, test: (one) => one.wave === wave.id };
      const account = accountRows().find(one => one.clean === clean);
      const row = trackerRows().find(one => !one.auto && has(one.name, wanted) && listed(one.name).length === wanted.length);
      // (A goal that's an Equity account's: what goes to that account)
      const goal = accountsData?.goals?.find(one => one.kind === "account" && cleanString(goalName(one)) === clean), saves = goal && accountRows().find(one => one.clean === cleanString(goal.account));
      if (saves && !row && !titles.has(clean)) return { ...thingOf(saves.name), label: goalName(goal) };
      const holds = (words) => [...titles.keys()].some(title => has(title, words));
      // ("Tracker food" is about food, and "payments" alone about any of them)
      const says = wanted.filter(word => !ASKING.has(word) || titles.has(word) || titles.has(stem(word)));
      if (!row && !account && !says.length && !(wanted.length > 1 && holds(wanted))) return null;
      if (!row && !account && !holds(wanted) && says.length && says.length < wanted.length) return thingOf(says.join(" "));
      // (Nothing with all of its words: the one that says the most by itself, "starbucks" of "starbucks runs")
      const least = holds(wanted) || row || account ? wanted : [...wanted].sort((a, b) => b.length - a.length).filter(word => word.length > 3 && holds([word])).slice(0, 1);
      if (!least.length) return null;
      // (The one title with those words is said as it's written: "insurance" as Car Insurance)
      const those = [...titles].filter(([key]) => has(key, least)), only = those.length === 1 ? capitalize(those[0][1]) : "";
      const inRow = row && new Set(row.titles.map(one => one.key)), counts = (one) => row.titles.some(alias => alias.key === one.key && (alias.count === "all" || (alias.count === "costs") === (one.amount < 0)));
      const mine = account && ((one) => [one.account, one.from].some(name => name && cleanString(name) === account.clean));
      return {
        label: account ? account.name : row ? row.name : only || capitalize(least.join(" ") === wanted.join(" ") ? said : least[0]), kind: account ? "account" : row ? "row" : "title", ...(account ? { index: account.index } : {}),
        ...(row ? { row: row.name, also: row.titles.map(one => one.name) } : {}),
        test: (one) => has(one.key, least) || (!!inRow?.has(one.key) && counts(one)) || (!!mine && mine(one))
      };
    };
    const found = words.map(said => [said, thingOf(said)]), left = out.map(said => [said, thingOf(said)]);
    const things = found.map(([, thing]) => thing).filter(Boolean), without = left.map(([, thing]) => thing).filter(Boolean).map(thing => {
      // ("Gas station snacks, not gas" leaves out what's only gas)
      const inside = thing.kind === "title" ? things.filter(one => one.kind === "title" && one.label.length > thing.label.length && has(cleanString(one.label), listed(thing.label))) : [];
      return inside.length ? { ...thing, test: (one) => thing.test(one) && !inside.some(other => other.test(one)) } : thing;
    });
    // A name nothing here has, without the words around it that are only the asking ("new roof goal" is "roof"), or "" when
    // it isn't said the way a thing is ("Bob, how much..." is who's asked)
    const nameIn = (said) => {
      const parts = said.split(" "), asks = (part) => wordsOf(part).every(word => ASKING.has(word) || SMALL.has(word));
      while (parts.length && asks(parts[0])) parts.shift();
      while (parts.length && asks(parts[parts.length - 1])) parts.pop();
      const name = parts.join(" "), all = text.toLowerCase(), at = all.indexOf(name);
      if (!name || at < 0) return name;
      const ahead = all.slice(0, at).trimEnd().split(/\s+/).filter(Boolean), after = all.slice(at + name.length);
      while (ahead.length && !SMALL.has(ahead[ahead.length - 1]) && !NAMING.test(ahead[ahead.length - 1]) && asks(ahead[ahead.length - 1])) ahead.pop();
      if (ahead.every(word => /^(hey|hi|hello|yo|ok|okay|thanks|so)$/.test(word)) && /^\s*(,|how|what|whats|can|could|show|tell|is|are|do|did|give|find|where|when|why|i|please)\b|^\s*,/.test(after)) return "";
      return NAMING.test(ahead.join(" ")) || (words.length === 1 && wordsOf(text).length < 4) ? name : "";
    };
    return {
      things, without, label: list(things.map(one => one.label), "and"), missing: [...new Set([...found, ...left].filter(([, thing]) => !thing).map(([said]) => nameIn(said)).filter(Boolean))],
      test: (one) => (!things.length || things.some(thing => thing.test(one))) && !without.some(thing => thing.test(one))
    };
  }
  // Titles a word that wasn't found might have meant
  const near = (said) => {
    const wanted = listed(said).filter(word => word.length > 2);
    return [...new Set(entries(oldest(), today).map(one => one.title))].filter(title => wordsOf(title).some(word => wanted.some(one => word.startsWith(one.slice(0, 4)) || one.startsWith(word.slice(0, 4)) && word.length > 3))).slice(0, 3);
  };

  // ---- Days ----

  const wholeMonth = (from, to) => from.getDate() === 1 && +to === +addDays(addMonths(new Date(from.getFullYear(), from.getMonth(), 1), 1), -1);
  const wholeYear = (from, to) => from.getMonth() === 0 && from.getDate() === 1 && to.getMonth() === 11 && to.getDate() === 31 && from.getFullYear() === to.getFullYear();
  const MONTHS = "January February March April May June July August September October November December".split(" ");
  // Days in words: "in November 2026", "on Fri 12/25/2026", "from 12/01 through 12/28"
  function when(from, to) {
    if (+from === +to) return +from === +today ? "today" : `on ${showWeekdayDate(from)}`;
    if (wholeMonth(from, to)) return `in ${MONTHS[from.getMonth()]} ${from.getFullYear()}`;
    if (wholeYear(from, to)) return `in ${from.getFullYear()}`;
    return `from ${showDayInYear(from)} through ${showDayInYear(to)}`;
  }
  const thisMonth = () => ({ from: new Date(today.getFullYear(), today.getMonth(), 1), to: addDays(addMonths(new Date(today.getFullYear(), today.getMonth(), 1), 1), -1) });

  // The days a question is about: [{ from, to }] (each one it names, or usual when it names none), with leaves(entry) for a
  // day it leaves out. ahead: a question about what's coming, so an open start is today
  function period(dates, usual, { ahead = false } = {}) {
    // (Not one whose day isn't known: "after groceries")
    const said = dates.filter(one => !one.out && !one.unknown).map(one => {
      const from = one.from ? dayOf(one.from) : ahead ? today : oldest();
      return { from, to: one.to ? dayOf(one.to) : from > today || ahead ? addMonths(from, 1) : today };
    }).filter((one, at, all) => one.from <= one.to && all.findIndex(other => +other.from === +one.from && +other.to === +one.to) === at); // ("This month against June", in June, is one span)
    const out = dates.filter(one => one.out).map(one => ({ from: one.from ? dayOf(one.from) : oldest(), to: one.to ? dayOf(one.to) : addMonths(today, 24) }));
    const spans = said.length ? said : [usual], first = spans.reduce((all, one) => earlier(all, one.from), spans[0].from), last = spans.reduce((all, one) => later(all, one.to), spans[0].to);
    // (Said as the part of them that's in those days: "this week, not the weekend" leaves out its own Saturday)
    const left = out.map(one => ({ from: later(one.from, first), to: earlier(one.to, last) })).filter(one => one.from <= one.to);
    return { spans, given: said.length > 0, words: list(spans.map(one => when(one.from, one.to)), "and"), leaves: (date) => out.some(one => date >= one.from && date <= one.to), outWords: list(left.map(one => when(one.from, one.to)), "and") };
  }
  // The same days one step back, to compare with: last month's for this month's (only as far into it), a year's for a
  // year's, and for any other days as many days just before them
  function before({ from, to }) {
    const end = earlier(to, today);
    const months = wholeYear(from, to) || (from.getMonth() === 0 && from.getDate() === 1 && getDayDifference(end, from) > 31) ? 12 : from.getDate() === 1 && from.getMonth() === end.getMonth() && from.getFullYear() === end.getFullYear() && getDayDifference(end, from) !== 6 ? 1 : 0;
    if (!months) { const days = getDayDifference(end, from) + 1; return { from: addDays(from, -days), to: addDays(from, -1) }; }
    const start = addMonths(from, -months);
    // (A whole month is compared with a whole one, however long each is)
    if (end < today && (wholeMonth(from, end) || wholeYear(from, end))) return { from: start, to: addDays(from, -1) };
    return { from: start, to: earlier(addMonths(end, -months), addDays(from, -1)) };
  }
  // The last so many whole months History has, newest first: [{ from, to }]
  function fullMonths(most) {
    const found = [], first = thisMonth().from;
    for (let back = 1; back <= most; back++) {
      const from = addMonths(first, -back);
      if (from < oldest()) break;
      found.push({ from, to: addDays(addMonths(from, 1), -1) });
    }
    return found;
  }

  // ---- In Bank ----

  const projection = (through) => projectionReaching(later(through, lookAheadEnd()), 0);
  // In Bank at the end of a day: what it was, or what the budget expects; null before the budget's History
  function inBankOn(date) {
    if (date >= today) return projection(date).inBankOn(date);
    return readInBank(budgetDayAt(date)?.text);
  }
  // The lowest In Bank gets from one day through another (from today on): { amount, date }
  function lowest(from, to, less = () => 0) {
    const ahead = projection(to);
    let found = null;
    for (let day = later(from, today); day <= to; day = addDays(day, 1)) {
      const amount = cents(ahead.inBankOn(day) + less(day));
      if (!found || amount < found.amount) found = { amount, date: day };
    }
    return found || { amount: inBankOn(to), date: to };
  }

  // ---- Recurring entries, accounts, wavelengths, and the tracker ----

  // [{ title, key, amount, percent (it has no amount of its own), type, often ("Every 2 Weeks"), monthly, account, ends (a
  // day, or null), wave, days(from, to), next (its next day from today, within a year, or null) }]. Ones that ended are left out
  function recurring() {
    return once("recurring", () => getParsedRecurringRows().filter(row => !row.parsed.endDate || row.parsed.endDate >= today).map(row => {
      const { title, account } = splitAccount(row.title), days = (from, to) => recurringHitDays(row.parsed, from, to);
      return {
        title: capitalize(title || account), key: titleKey(row.title), amount: row.amt, percent: row.percent, type: TYPES.get(getSpecialType(row.sprite)) || "regular", often: formatFrequency(row.parsed.frequency), account,
        monthly: cents(row.amt * timesPerMonth(row.parsed.frequency)), ends: row.parsed.endDate, wave: recurringWavelength(row.title, row.sprite), days, next: days(today, addMonths(today, 12))[0] || null, ref: JSON.stringify([row.title, baseSprite(row.sprite)])
      };
    }));
  }
  const waves = () => wavelengthList();
  // The tracker's rows: [{ name, auto (it fills in by itself), titles: [{ key, name, count }], index }]
  const trackerRows = () => once("rows", () => trackerData.map((row, index) => ({ row, index })).filter(({ row, index }) => index > 0 && row && !isSeparatorRow(row) && String(row[0] ?? "").trim()).map(({ row, index }) => ({
    index, name: String(row[0]).replace("\u2B55\uFE0F", "").trim(), auto: TRACKER_AUTO_ROWS.includes(cleanString(row[0])), titles: aliasList(row[4]).map(one => ({ key: one.clean, name: one.title, count: one.count }))
  })));
  const accounts = () => once("accounts", () => otherAccounts().map(({ name, balance }) => ({ name, balance })));

  // What Details.js is told of the budget, to know its names and days in a question (the page adds the holidays and states):
  // { today, names: [{ name, kind, next, last }], paydays }. next and last: the days nearest today, for "before rent"
  function known() {
    const seen = new Map(), names = [];
    for (const one of entries(oldest(), addMonths(today, 12))) {
      const days = seen.get(one.key) || { name: one.title, kind: "entry" };
      if (one.date > today) days.next ||= formatToYMD(one.date); else Object.assign(days, { name: one.title, last: formatToYMD(one.date) });
      seen.set(one.key, days);
    }
    for (const row of recurring()) names.push({ ...seen.get(row.key), name: row.title, kind: "recurring", ...(row.next ? { next: formatToYMD(row.next) } : {}) });
    const have = new Set(recurring().map(row => row.key)), add = (name, kind) => { if (name) names.push({ name, kind }); };
    for (const [key, one] of seen) if (one.name && !have.has(key)) names.push(one);
    for (const goal of accountsData?.goals || []) add(goalName(goal), "goal");
    for (const { name } of accounts()) add(name, "account");
    for (const { name } of waves()) add(name, "wavelength");
    return { today: formatToYMD(today), names, paydays: paydaysBetween(addDays(today, -45), addDays(today, 75)).map(formatToYMD) };
  }

  // ---- Words ----

  const money = (amount) => formatMoney(cents(amount));
  const plural = (many, one, more = `${one}s`) => `${many.toLocaleString("en-US")} ${many === 1 ? one : more}`;
  function list(items, joint = "and") {
    return items.length < 3 ? items.join(` ${joint} `) : `${items.slice(0, -1).join(", ")}, ${joint} ${items[items.length - 1]}`;
  }
  const share = (part, whole) => (whole > 0 ? Math.round(part / whole * 100) : 0);
  // "3 days ago", "today", "in 2 weeks"
  function away(date) {
    const days = getDayDifference(date, today), far = Math.abs(days);
    if (!days) return "today";
    if (far === 1) return days > 0 ? "tomorrow" : "yesterday";
    const words = far < 14 ? plural(far, "day") : far < 60 ? `${plural(Math.round(far / 7), "week")}` : far < 730 ? plural(Math.round(far / 30.44), "month") : `${Math.round(far / 36.525) / 10} years`;
    return days > 0 ? `in ${words}` : `${words} ago`;
  }

  return {
    dateOf: (year, month, day) => new Date(year, month, day), isoOf: formatToYMD, known, today, oldest, entries, totals, byTitle, about, near, period, before, fullMonths, thisMonth, when, dayOf, earlier, later, inBankOn, lowest, projection, recurring, waves, trackerRows, accounts,
    money, plural, list, share, away, sum, cents,
    day: showDayInYear, weekday: (date) => showWeekdayDate(date), monthName: (date) => `${MONTHS[date.getMonth()]} ${date.getFullYear()}`,
    addDays, addMonths, daysBetween: (from, to) => getDayDifference(to, from),
    lookAhead: () => lookAheadEnd(), paydays: (from, to) => paydaysBetween(from, to), payday: () => shared.payday(), pace: () => paceFigures(shared.spending()), weekSpent: () => lastWeekSpent(shared.spending()), bigBills: () => shared.bills(),
    trackerDays: () => trackerDays(), tracked: (from, to) => trackerTotals(from, to), waveLimits: () => once("limits", () => waveGoalStatus()), limitWords: (one) => `${money(one.used)} of ${money(one.limit)} ${goalWindowWords(one.goal)}`, waveMax: (id, total, whole) => waveMaxStanding(id, total, whole),
    goals: () => once("goals", () => (accountsData?.goals || []).map((goal, index) => ({ goal, name: goalName(goal), ref: `${index}:${goalName(goal)}`, target: goalTarget(goal), ...goalPlan(goal, shared) }))),
    goalOn: (goal, date) => goalValueOn(goal, projection(aheadLimit()), date), goalReached: (goal) => firstDayReached(goal, projection(aheadLimit())),
    warnings: () => once("warnings", () => pageCards.filter(card => card.highlight).map(card => ({ id: card.def.id, title: card.def.title, text: card.highlight.text, warn: !!card.highlight.warn }))),
    // (An Equity account picked for In Bank, on Home or on Bob's page: then Home's cards show that account's figures)
    shownAccount: () => shownAccountName()
  };
}
