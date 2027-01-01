// Money in and out, from the budget's entries: what was spent or came in, on what, in which days, and how that compares.
// Its ways of asking (index.json) share one answer: what was asked comes first, and the rest of what the days hold follows
// it, short. (See Bob/Budget.js for what a tool is given and gives back.)

// What a question asks for besides its way: the words that say so
const LAST = /\b(when (did|was|were|have|has)|last time|most recent|how long (has it been|since|ago)|when.* last)\b/, FIRST = /\bfirst time\b|\bwhen did (i|we) (start|first)\b/;
const COUNT = /\bhow (many times|often|many)\b/, THINGS = /\bhow many (?!(more |other |whole )?(days?|weeks?|months?|years?|dollars|bucks)\b)/, KEPT = /\b(more than (i|we) (make|made|earn|earned|bring|brought)|break even|broke even|living within|net|keep|kept|left over|come out ahead|in the (red|black))\b/;
const PACE = /\b(on pace|pace|at this rate|on track to|by the end of (the|this))\b/, NONE = /\b(no|zero|without)[- ](spend|spending)\b|\bdays?\b.*\b(didn'?t|not) spend\b|\bsp(end|ending|ent) (nothing|zero)\b/;
const PRICE = /\b(go|gone|went|going|goes) up\b|\bprice\b|\bincreas|\braised?\b|\bmore expensive\b|\bused to (be|cost|pay)\b/, BACK = /\brefund|\breimburs|\breturned\b|\b(got|get|getting) (money |it )?back\b/;
const WEEKDAY = /\b(what|which) day\b|\bday of the week\b|\bweekends?\b.*\bweekdays?\b/, WHICH = /\b(what|which) month\b/, MONTHLY = /\b(each|every|by|per|a) month\b|\bmonth (by|to|over) month\b|\bmonthly\b|\btrend/;
const GAINS = /\b(income|incomes|deposits?|gains?|earn|earned|earning|earnings|came in|come in|coming in|paid me|made|make)\b/, MOST = /\bmost (on|of)\b|\bspend the most\b|\bspent the most\b|\bate up\b|\b(categor|titles?|places?|things?)/;
// (What's usually entered and hasn't been: "anything I forgot to add")
const FORGOT = /\b(forg[eo]t(ten)? (to (add|enter|put|log|record|write|include|count)|any|some|add|enter|log)|forgotten|missing|missed|left (out|off)|leave out|leaving out|haven'?t (i |we )?(added|entered|put|logged|recorded)|didn'?t (i |we )?(add|enter|put in|log|record)|not (added|entered|logged))\b|\b(common|usual|regular|normal|typical) (entry|entries|costs?|charges?|expenses?|purchases?)\b.*\b(not|haven'?t|hasn'?t|wasn'?t|weren'?t|didn'?t|isn'?t|aren'?t|wasnt)\b/;
const AHEAD = /\b(project(ed|ion|ions)?|forecast(ed)?|expected)\b/;
const SMALLEST = /\b(smallest|lowest|least|cheapest|littlest|tiniest)\b(?! (likely|important)\b)/;

// Its sections, each a way of asking: what its button says, and what it stands for (about: " on Gas", days: "in May 2026")
const SECTIONS = {
  "Home/Spending": ["What I Spent", (about, days) => `how much did i spend${about} ${days}`], "Home/Income": ["What Came In", (about, days) => `how much came in ${days}`],
  "Home/Compare": ["Compared With Before", (about, days) => `compare what i spent${about} ${days} with before`], "Home/Biggest": ["Biggest Costs", (about, days) => `biggest costs${about} ${days}`],
  "Home/Where it went": ["Where It Went", (about, days) => `where did my money go ${days}`], "Home/Usual spending": ["A Usual Month", (about) => `what do i usually spend${about}`],
  "Home/Odd charges": ["Anything Odd", (about, days) => `any odd charges ${days}`], "Home/Search": ["Every Entry", (about, days) => `find${about.replace(" on ", " ")} ${days}`],
  "Bob/Wavelengths": ["By Wavelength", (about, days) => `how much was on each wavelength ${days}`], "Bob/Savings rate": ["What I Kept", (about, days) => `how much did i keep ${days}`],
  "Bob/Tracker": ["On The Tracker", (about, days) => `what's on the tracker ${days}`]
};
// The ones next to each, the nearest first (named: about one thing, so what's about all of it is left out)
const NEXT = {
  Spending: ["Home/Where it went", "Home/Compare", "Bob/Wavelengths", "Home/Biggest"], Income: ["Bob/Savings rate", "Home/Compare", "Home/Spending"], Search: ["Home/Spending", "Home/Usual spending", "Home/Biggest"],
  Compare: ["Home/Usual spending", "Home/Where it went", "Home/Spending"], Biggest: ["Home/Where it went", "Home/Odd charges", "Home/Spending"], "Where it went": ["Bob/Wavelengths", "Home/Compare", "Home/Biggest"],
  "Usual spending": ["Home/Compare", "Home/Spending", "Home/Where it went"], "Odd charges": ["Home/Biggest", "Home/Spending"], Wavelengths: ["Home/Where it went", "Home/Compare", "Bob/Tracker"],
  "Savings rate": ["Home/Where it went", "Home/Income", "Home/Spending"], Tracker: ["Home/Where it went", "Bob/Wavelengths", "Home/Spending"]
};
const WHOLE = new Set(["Home/Income", "Home/Where it went", "Bob/Wavelengths", "Bob/Savings rate", "Bob/Tracker", "Home/Odd charges"]);

export function run(details, { way, asked, read }) {
  const said = asked.toLowerCase(), kind = way.split("/")[1], { money, plural, list, share, day, when } = read;
  // ("My savings rate" isn't about what's titled Savings)
  const wanted = read.about(kind === "Savings rate" ? { ...details, words: details.words.filter(word => !/^savings?\b/i.test(word)) } : details), month = read.thisMonth();
  // ("How much of my money goes to Wants" is that wavelength's share, not what's kept)
  if (kind === "Savings rate" && wanted.things.length && wanted.things.every(thing => thing.kind === "wave")) return run(details, { way: "Bob/Wavelengths", asked, read });
  // (What's kept is out of everything that came in, whatever else is named: "my savings rate after groceries")
  if (kind === "Savings rate") Object.assign(wanted, { things: [], without: [], label: "", test: () => true });
  if (!["Tracker", "Wavelengths", "Savings rate"].includes(kind) && FORGOT.test(said) && !wanted.things.length) return missing();
  const tracking = kind === "Tracker", limits = kind === "Wavelengths" ? read.waveLimits().filter(one => !wanted.things.length || wanted.things.some(thing => thing.id === one.id)) : [];
  const usual = kind === "Search" || LAST.test(said) || FIRST.test(said) ? { from: read.oldest(), to: read.addMonths(read.today, 1) } : kind === "Odd charges" ? { from: read.addDays(read.today, -90), to: read.today }
    : tracking ? read.trackerDays() : AHEAD.test(said) && !LAST.test(said) && ["Income", "Spending"].includes(kind) ? { from: read.addDays(read.today, 1), to: read.addMonths(read.today, 12) } : month;
  // ("After groceries" is what's left once they're paid, not days, and "before payday" beside other days adds none)
  const dates = details.dates.filter((one, at, all) => one.out || !(/^after\b/i.test(one.said) && WHOLE.has(way) && details.names.some(name => one.said.toLowerCase().includes(name.name.toLowerCase()))) && !(!one.from && one.to && read.dayOf(one.to) > read.today && all.some(other => other.from && !other.out)))
    .map(one => (!one.out && !one.from && one.to && read.dayOf(one.to) > read.today ? { ...one, from: read.isoOf(month.from) } : one));
  // (An amount beside the tracker or a savings rate is what it's held against, not which entries)
  const days = read.period(dates, usual), size = sizeOf(tracking || kind === "Savings rate" ? { money: [] } : details, read);
  const inDays = ({ from, to }) => read.entries(from, to).filter(one => !days.leaves(one.date));
  // ("My bills last week", "costs over $50": only those, when nothing's named)
  const only = kind === "Search" && !wanted.things.length ? KINDS.find(([, pattern]) => pattern.test(said)) : null;
  const mine = (one) => wanted.test(one) && size.test(one) && (!only || only[2](one));
  // (Days named twice, or that overlap, count once)
  const within = (one) => days.spans.some(span => one.date >= span.from && one.date <= span.to), first1 = days.spans.reduce((all, span) => read.earlier(all, span.from), days.spans[0].from), last1 = days.spans.reduce((all, span) => read.later(all, span.to), days.spans[0].to);
  const every = read.entries(first1, last1).filter(one => within(one) && !days.leaves(one.date));
  const found = every.filter(mine), past = found.filter(one => one.date <= read.today), ahead = found.filter(one => one.date > read.today);
  const now = read.totals(past), coming = read.totals(ahead), named = wanted.things.length > 0 || size.words !== "", what = wanted.label, sized = size.words ? ` in amounts ${size.words}` : "", on = `${what ? ` on ${what}` : ""}${sized}`;
  const every2 = read.totals(every.filter(one => one.date <= read.today));
  const wave = wanted.things.length === 1 && wanted.things[0].kind === "wave" ? wanted.things[0] : null;
  const figures = { spent: now.spent, got: now.got, count: past.length, from: days.spans[0].from, to: days.spans[days.spans.length - 1].to };

  // Whether it's about what came in: its way, or what was named only ever comes in
  // (Nothing in those days: what it's ever been)
  const ever = named && !now.costs.length && !coming.costs.length && !now.gains.length ? read.totals(read.entries(read.oldest(), read.addMonths(read.today, 12)).filter(mine)) : null;
  const asksIn = kind === "Income" || (!!ever?.gains.length && !ever.costs.length) || (["Biggest", "Compare", "Usual spending", "Search"].includes(kind) && GAINS.test(said.replace(/\bmake sure\b/g, "")) && !/\b(spen[dt]|cost|bill|expens|bought|paid for)/.test(said));
  let income = asksIn || ((wanted.things.length > 0 || !/\b(spen[dt]|cost|bought|paid)\b/.test(said)) && named && !now.costs.length && !coming.costs.length && now.gains.length > 0);
  // (Or only ever moved: what went into an Equity account, or out of it when that's below $0)
  let moving = named && !income && !now.costs.length && !coming.costs.length && !now.gains.length && (now.moves.length + coming.moves.length > 0 || (!!ever?.moves.length && !ever.costs.length && !coming.gains.length));
  const account = wanted.things.find(thing => thing.kind === "account")?.label.toLowerCase();
  const into = (one) => (one.from && one.from.toLowerCase() === account ? one.amount : -one.amount), moved = (some) => read.sum(some.moves, into);
  const side = (some) => (income ? some.got : moving ? Math.abs(moved(some)) : some.spent), entriesOf = (some) => (income ? some.gains : moving ? some.moves : some.costs), verb = income ? "came in" : "spent";
  const through = when(days.spans[0].from, read.earlier(days.spans[0].to, read.later(read.today, days.spans[0].from))), span = days.spans[0], one = days.spans.length === 1;
  const shownDays = `${one ? through : days.words}${days.outWords ? `, but not ${days.outWords}` : ""}`;

  const lines = [], cards = [], offers = [];
  let compares = "";
  const least = SMALLEST.test(said);
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const upper = (words) => words.replace(/^./, letter => letter.toUpperCase()), first = upper;
  const headline = (some, where) => income
    ? `${first(where)}, ${money(some.got)} came in${what ? ` from ${what}` : ""}${sized && !what ? "," : ""}${sized} (${plural(some.gains.length, "entry", "entries")}).`
    : moving ? `You moved ${money(side(some))} ${moved(some) < 0 ? "out of" : "into"} ${what} ${where} (${plural(some.moves.length, "transfer")}). Transfers aren't counted as spending.`
    : `You spent ${money(some.spent)}${on} ${where} (${plural(some.costs.length, "entry", "entries")}${some.costs.length > 1 ? `, about ${money(some.spent / some.costs.length)} each` : ""}).`;

  // ---- What's near it, for any way ----

  function compared() {
    // (With days left out, the ones before wouldn't be as many)
    if (!one || span.from > read.today || days.outWords) return;
    const back = read.before(span);
    if (back.from < read.oldest()) return;
    // (None left out of these days, so none of the ones before: "this month besides last week", in a month's first week)
    const then = side(read.totals(read.entries(back.from, back.to).filter(mine))), here = side(now), off = read.cents(here - then);
    if (!then && !here) return;
    say(`${Math.abs(off) < 0.01 ? "That's the same as" : `That's ${money(Math.abs(off))} ${off > 0 ? "more" : "less"} than`} ${when(back.from, back.to)} (${money(then)}).`);
    figures.before = then;
  }
  function planned() {
    const limit = read.addMonths(read.today, 24);
    if (coming.costs.length || coming.gains.length) say(`Still to come ${one && !days.outWords ? `by ${day(read.earlier(span.to, limit))}` : "in those days"}: ${[side(coming) ? money(side(coming)) + (income ? " in" : "") : "", income ? (coming.spent ? `${money(coming.spent)} out` : "") : coming.got ? `${money(coming.got)} in` : ""].filter(Boolean).join(", and ")} (${plural(ahead.filter(item => item.type !== "transfer").length, "entry", "entries")}).`);
  }
  // A usual month: the middle of the last 6 whole ones, so one odd month doesn't count for much
  function usualMonth(lead = "A usual month is about") {
    // (Only some amounts of a thing don't have a usual month worth saying)
    if (size.words && lead) return null;
    const months = read.fullMonths(6).map(span2 => side(read.totals(read.entries(span2.from, span2.to).filter(mine))));
    if (!months.length) return null;
    const middle = middleOf(months), average = read.cents(months.reduce((all, item) => all + item, 0) / months.length);
    Object.assign(figures, { usual: read.cents(middle), average, months });
    // (Something that only comes some months has no usual one, so what it averages says more)
    const odd = middle < 0.01 && average >= 0.01;
    if (average < 0.01) return { middle, average, months };
    if (lead) say(`${odd ? "It averages" : lead} ${money(odd ? average : middle)}${what ? ` ${income ? "from" : "on"} ${what}` : ""}${odd ? " a month" : ""} (the last ${months.length === 1 ? "whole month" : `${months.length} whole months`}).`);
    return { middle, average, months };
  }
  function edges() {
    const some = entriesOf(now);
    if (some.length < 2) return;
    const last = some[some.length - 1], most = some.reduce((a, b) => (Math.abs(b.amount) > Math.abs(a.amount) ? b : a));
    const alone = read.byTitle(some).length < 2;
    say(`The last was ${day(last.date)}${alone ? "" : `, ${last.title}`} (${money(Math.abs(last.amount))}), and the biggest ${day(most.date)}${alone ? "" : `, ${most.title}`} (${money(Math.abs(most.amount))}).`);
  }
  function top(some = entriesOf(now), lead = income ? "Most of it was from" : "The most went to") {
    const titles = read.byTitle(some);
    if (titles.length > 1) say(`${lead} ${list(titles.slice(0, 3).map(item => `${item.name} (${money(item.amount)})`))}.`);
    return titles;
  }
  function byWave() {
    const parts = [...read.waves(), { id: "none", name: "no wavelength" }].map(item => ({ ...item, amount: read.totals(past.filter(line => line.wave === item.id)).spent })).filter(item => item.amount > 0);
    if (parts.length > 1 || (parts.length && parts[0].id !== "none")) say(`By wavelength: ${list(parts.map(item => `${item.name} ${money(item.amount)} (${share(item.amount, now.spent)}%)`))}.`);
    return parts;
  }
  function kept() {
    if (every2.got || every2.spent) say(`In all, ${money(every2.got)} came in and ${money(every2.spent)} went out ${shownDays}, so you ${every2.kept >= 0 ? "kept" : "spent"} ${money(Math.abs(every2.kept))}${every2.kept >= 0 ? "" : " more than came in"}.`);
  }
  // What else was named: transfers with those words, money back, and a recurring entry by that name
  function also() {
    if (!what) return;
    if (!income && now.got) say(`${money(now.got)} came back in (${plural(now.gains.length, "entry", "entries")}), so it's ${money(now.spent - now.got)} after that.`);
    if (income && now.spent) say(`${money(now.spent)} went out with ${what || "that amount"} too.`);
    if (now.moves.length && !moving) say(`Transfers aren't counted as ${income ? "income" : "spending"}: ${plural(now.moves.length, "one", "ones")} with ${what || "that amount"} came to ${money(now.moves.reduce((all, item) => all + Math.abs(item.amount), 0))}.`);
    const hidden = read.totals(past.filter(item => item.type === "hidden"));
    if (side(hidden) && side(hidden) !== side(now)) say(`${money(side(hidden))} of it is Hidden, which doesn't change In Bank.`);
    for (const row of read.recurring().filter(item => wanted.things.some(thing => thing.kind !== "wave" && thing.kind !== "type" && thing.test({ key: item.key, amount: item.amount || -1, type: item.type, account: item.account, from: "" }))).slice(0, 2)) say(`${row.title} is a recurring entry: ${row.percent === null ? money(Math.abs(row.amount)) : "a %"} ${row.often.toLowerCase()}${row.next ? `, next on ${day(row.next)}` : ""}.`);
  }
  function yearSoFar() {
    const from = read.dateOf(read.today.getFullYear(), 0, 1);
    if (one && +span.from <= +from) return;
    const some = side(read.totals(read.entries(from, read.today).filter(mine)));
    if (some) say(`${read.oldest() > from ? `Since your History starts, ${day(read.oldest())}` : "This year so far"}: ${money(some)}.`);
    figures.year = some;
  }

  // ---- Nothing by that name ----

  const lost = wanted.missing.map(word => `"${word}"`);
  if (lost.length && !wanted.things.length) {
    const close = wanted.missing.flatMap(read.near), waves = read.waves().map(one => one.name);
    if (kind === "Wavelengths" && waves.length) say(`You don't have a wavelength called ${list(lost, "or")}. Yours: ${list(waves.slice(0, 8))}.`);
    else say(`I didn't find ${list(lost, "or")} in any entry's title${close.length ? `. Close to it: ${list([...new Set(close)].slice(0, 3))}` : ""}.`);
    offers.push(...[...new Set(close)].slice(0, 2).map(title => ({ says: title, way, asks: `find ${title.toLowerCase()} ${daysAgain()}`.trim() })));
    if (kind === "Search" && !size.words) return { understood: `Entries with ${list(lost, "or")}, ${days.words}`, text: lines, cards, offers, figures: { ...figures, count: 0 } };
    say(`Everything ${days.words}, whatever its title:`);
  } else if (lost.length) say(`(I didn't find ${list(lost, "or")} in any title, so that isn't counted.)`);

  // Something named, and nothing of it in those days: the last one, and the next
  const nothing = named && !found.length;
  if (nothing) {
    const all = read.entries(read.oldest(), read.addMonths(read.today, 12)).filter(mine), last = all.filter(item => item.date <= read.today).pop(), next = all.find(item => item.date > read.today);
    say(`Nothing${what ? ` for ${what}` : ""}${size.words ? ` ${size.words}` : ""} ${days.words}${days.outWords ? `, leaving out ${days.outWords === "today" ? "today" : `what's ${days.outWords}`}` : ""}.${last ? ` The last was ${last.title} on ${day(last.date)} (${money(last.amount)}), ${read.away(last.date)}.` : ""}${next ? ` The next is on ${day(next.date)} (${money(next.amount)}).` : ""}`);
    usualMonth(); if (!size.words) yearSoFar(); also();
    return { understood: understood(), text: lines.slice(0, 6), cards, offers: nextTo(), figures: { ...figures, last: last?.date || null } };
  }

  // ---- What was asked, first ----

  if (one && (span.from > read.today || (+span.from === +read.today && span.to > read.today && (AHEAD.test(said) || /\b(will|next|future|coming)\b/.test(said)))) && ["Spending", "Income", "Where it went", "Wavelengths", "Savings rate"].includes(kind)) allAhead();
  else if (LAST.test(said) && named && kind !== "Compare" && kind !== "Odd charges") {
    const some = past.filter(item => item.amount), last = some[some.length - 1], sameDay = last ? some.filter(item => +item.date === +last.date) : [];
    if (last) {
      say(`The last ${what || "one"} was ${read.weekday(last.date)}, ${read.away(last.date)}: ${list(sameDay.slice(-3).map(item => (item.title === what ? money(item.amount) : `${item.title} (${money(item.amount)})`)))}.`);
      const several = new Set(some.map(item => +item.date)).size, gap = several > 2 ? read.daysBetween(some[0].date, last.date) / (several - 1) : 0;
      if (gap) say(`There have been ${plural(some.length, "entry", "entries")} since ${day(some[0].date)}, about every ${gap < 1.5 ? "day" : `${Math.round(gap)} days`}.`);
      figures.last = last.date;
    }
    if (ahead.length) say(`The next${days.given ? " of them" : ""} is ${read.weekday(ahead[0].date)} (${money(ahead[0].amount)}).`);
    usualMonth(); yearSoFar(); also();
  } else if (LAST.test(said) && !named && ["Income", "Spending"].includes(kind) && (income ? now.gains : now.costs).length) lastOne();
  else if (FIRST.test(said) && named && past.length) {
    say(`The first ${what || "one"} in your budget was ${read.weekday(past[0].date)}, ${read.away(past[0].date)}: ${past[0].title} (${money(past[0].amount)}). (Your History starts ${day(read.oldest())}.)`);
    say(`Since then: ${plural(past.length, "entry", "entries")}, ${money(side(now))} in all.`);
    figures.first = past[0].date;
    usualMonth(); also();
  } else if (KEPT.test(said) && !named) {
    say(`${every2.kept >= 0 ? "Yes, you came out ahead" : "No, more went out than came in"}: ${money(every2.got)} came in and ${money(every2.spent)} went out ${shownDays}, ${every2.kept >= 0 ? "leaving" : "a difference of"} ${money(Math.abs(every2.kept))}.`);
    figures.kept = every2.kept;
    compared(); planned(); top(); byWave();
  } else if (NONE.test(said)) {
    const spent = new Set(now.costs.map(item => +item.date)), whole = new Set(days.spans.flatMap(item => Array.from({ length: Math.max(0, read.daysBetween(item.from, read.earlier(item.to, read.today)) + 1) }, (none, at) => read.addDays(item.from, at))).filter(date => !days.leaves(date)).map(Number)).size;
    const own = new Set(now.costs.filter(item => !item.recurring && !item.sheet).map(item => +item.date));
    say(`${plural(whole - spent.size, "day")} of ${whole} had no spending${on} ${shownDays}.`);
    say(`Leaving out recurring entries, it's ${plural(whole - own.size, "day")}.`);
    Object.assign(figures, { free: whole - spent.size, freeOwn: whole - own.size });
    say(headline(now, shownDays)); compared();
  } else if (kind === "Odd charges") oddOnes();
  else if (PRICE.test(said) && wanted.things.some(thing => thing.kind !== "wave")) prices();
  else if (kind === "Compare") compare();
  else if (kind === "Biggest") biggest();
  else if (kind === "Where it went") whereItWent();
  else if (kind === "Usual spending") usually();
  else if (kind === "Savings rate") savingsRate();
  else if (tracking) tracker();
  else if (kind === "Wavelengths") wavelengths();
  else if (WEEKDAY.test(said) || WHICH.test(said)) spread();
  else if (MONTHLY.test(said) && !days.given) usually();
  else if (PACE.test(said) && one && span.to > read.today && span.from <= read.today) pace();
  else if (kind === "Search") search();
  else {
    if (BACK.test(said) && named && now.gains.length) say(`${money(now.got)} came back from ${what} ${shownDays} (${plural(now.gains.length, "entry", "entries")}).`);
    if (COUNT.test(said) && named) figures.count = entriesOf(now).length;
    if (COUNT.test(said) && named) say(`${plural(entriesOf(now).length, "time")} ${shownDays}: ${money(side(now))} in all${entriesOf(now).length > 1 ? `, about ${money(side(now) / entriesOf(now).length)} each` : ""}.`);
    // ("How many things did I buy last week")
    else if (THINGS.test(said) && !named && !moving && entriesOf(now).length) {
      figures.count = entriesOf(now).length;
      say(`${plural(figures.count, income ? "deposit" : "cost")} ${shownDays}: ${money(side(now))} in all${figures.count > 1 ? `, about ${money(side(now) / figures.count)} each` : ""}.`);
    }
    else say(headline(now, shownDays));
    if (!one) for (const item of days.spans) say(`${when(item.from, item.to).replace(/^./, letter => letter.toUpperCase())}: ${money(side(read.totals(inDays(item).filter(line => mine(line) && (line.date <= read.today || item.from > read.today)))))}${item.from > read.today ? " planned" : ""}.`);
    if (wanted.things.length > 1) say(list(wanted.things.map(thing => `${thing.label}: ${money(side(read.totals(past.filter(thing.test))))}`)) + ".");
    compared(); planned();
    if (named) { usualMonth(); yearSoFar(); edges(); also(); } else { top(); if (!income) byWave(); kept(); usualMonth(); }
  }

  if (found.length && !cards.some(card => card.type === "entries") && cards.length < 3 && !tracking && !["Odd charges", "Savings rate"].includes(kind)) cards.push({ type: "entries", title: what || "Entries", entries: [...found].filter(item => kind === "Search" || named || (income ? item.amount > 0 : item.amount < 0) && item.type !== "transfer").reverse() });
  if (wave && cards.length < 3) cards.push({ type: "bob.wavelength", ref: wave.id });
  return { understood: understood(), text: lines.slice(0, 6), cards, offers: nextTo(), figures };

  // What's entered again and again (4 times or more, usually every 45 days or less), and is well past when it would have been:
  // more than 1.6 times as long as usual, but not so long that it has stopped. Recurring entries add themselves, so they're not here
  function missing() {
    const own = new Set(read.recurring().map(row => row.key)), groups = new Map(), said2 = details.money[0] || details.numbers.find(item => item.value > 4), about = said2 ? sizeOf({ money: [{ ...said2, ...(said2.bound || said2.upTo !== undefined ? {} : { about: true }) }] }, read) : sizeOf({ money: [] }, read);
    for (const item of read.entries(read.later(read.oldest(), read.addMonths(read.today, -12)), read.today)) if (item.amount && item.type !== "transfer" && !item.recurring && !own.has(item.key)) { if (!groups.has(item.key)) groups.set(item.key, []); groups.get(item.key).push(item); }
    const regular = [...groups.values()].map(some => {
      const dates = some.map(item => item.date).filter((date, at, all) => !at || +date !== +all[at - 1]), gaps = dates.slice(1).map((date, at) => read.daysBetween(dates[at], date)), gap = gaps.length > 2 ? middleOf(gaps) : 0, last = some[some.length - 1];
      return { name: last.title, amount: read.cents(middleOf(some.map(item => item.amount))), gap, last, since: read.daysBetween(last.date, read.today), count: some.length };
    }).filter(item => item.count > 3 && item.gap >= 2 && item.gap <= 45 && about.test(item));
    const late = regular.filter(item => item.since > Math.max(item.gap * 1.6, item.gap + 3) && item.since <= item.gap * 4 + 30).sort((a, b) => b.since / b.gap - a.since / a.gap), waiting = read.entries(read.addDays(read.today, -60), read.today).filter(item => item.wait && item.amount && about.test(item)), at = about.words ? ` ${about.words}` : "";
    const words = (item) => `${item.name} (usually about every ${Math.round(item.gap)} days, around ${money(Math.abs(item.amount))}, and last on ${read.day(item.last.date)})`, lines2 = [], add = (line) => lines2.push(line);
    add(late.length ? `${plural(late.length, "thing")} you enter regularly${at} ${late.length > 1 ? "haven't" : "hasn't"} come up when ${late.length > 1 ? "they usually do" : "it usually does"}: ${list(late.slice(0, 4).map(words))}.` : `Nothing you enter regularly${at} looks overdue.`);
    if (waiting.length) add(`${plural(waiting.length, "placeholder is", "placeholders are")} still waiting: ${list(waiting.slice(-3).map(item => `${item.title} (${money(item.amount)}) on ${read.day(item.date)}`))}.`);
    const rest = regular.filter(item => !late.includes(item)).sort((a, b) => b.count - a.count);
    if (!late.length && rest.length) add(`What you enter the most${at}: ${list(rest.slice(0, 3).map(words))}.`);
    if (about.words && !regular.length) { const close = [...groups.values()].flat().filter(item => about.test(item)).slice(-3); add(close.length ? `Entries ${about.words} in the last year: ${list(close.map(item => `${item.title} (${money(item.amount)}) on ${read.day(item.date)}`))}.` : `No entry you added by hand in the last year is ${about.words}.`); }
    const hand = read.entries(read.later(read.oldest(), read.addMonths(read.today, -12)), read.today).filter(item => item.amount && !item.recurring && !item.sheet), last = hand[hand.length - 1];
    if (last) add(`The last entry you added by hand is ${last.title} (${money(last.amount)}) on ${read.day(last.date)}, ${read.away(last.date)}.`);
    add("I only see your budget, so your bank or card's own list is the one to check it against. Recurring entries add themselves.");
    const both = [...late.map(item => item.last), ...waiting].sort((a, b) => b.date - a.date);
    return {
      understood: `Regular entries${at} that haven't come up lately`, text: lines2.slice(0, 6), cards: both.length ? [{ type: "entries", title: "The Last Of Each", entries: both }] : [],
      offers: [["Home/Odd charges", ""], ["Home/Usual spending", ""], ["Home/Biggest", "last month"]].map(([id, days2]) => ({ says: SECTIONS[id][0], way: id, asks: SECTIONS[id][1]("", days2).trim() })), figures: { late: late.length, waiting: waiting.length, regular: regular.length }
    };
  }

  // The days, as a button asks for them again: with their years, when they aren't all behind them this year
  function daysAgain() {
    const latest = days.spans.reduce((a, b) => (b.from > a.from ? b : a)), said2 = when(latest.from, latest.to);
    if (!days.given) return "";
    if (!/\d\d\/\d\d/.test(said2) || (latest.to <= read.today && latest.to.getFullYear() === latest.from.getFullYear())) return said2;
    return +latest.from === +latest.to ? `on ${written(latest.from)}` : `from ${written(latest.from)} through ${written(latest.to)}`;
  }

  function nextTo() {
    const about = wanted.things.length ? ` on ${wanted.things.map(thing => thing.label.toLowerCase()).join(" and ")}` : "", these = daysAgain();
    const next = [...new Set([...NEXT[kind], "Home/Compare"])].filter(id => id !== way && !(named && WHOLE.has(id)) && (named || id !== "Home/Search")).slice(0, 3);
    return [...offers, ...next.map(id => ({ says: SECTIONS[id][0], way: id, asks: SECTIONS[id][1](about, these).trim() }))].slice(0, 4);
  }

  function written(date) { return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`; }

  // ---- Each way's own ----

  function understood() {
    const lead = { Search: "Entries", Income: "Money in", Compare: income ? "Money in, compared" : "Compared", Biggest: `The ${least ? "smallest" : "biggest"}${income ? " money in" : ""}`, "Where it went": "Where it went", "Usual spending": income ? "Money in, usually" : "Usually", "Odd charges": "Anything out of place", Wavelengths: "Wavelengths", "Savings rate": "Saved out of what came in", Tracker: "The tracker" }[kind] || (income ? "Money in" : moving ? "Moved" : "Spent");
    const row = wanted.things.find(thing => thing.kind === "row");
    if (compares) return `${income ? "Money in, compared" : "Compared"}${what ? `: ${what}` : ""}${size.words ? `, ${size.words}` : ""}, ${compares}`;
    return `${only ? only[0] : lead}${what ? (kind === "Search" ? ` with ${what}` : `: ${what}`) : ""}${row ? ` (the tracker's row: ${list(row.also.slice(0, 5))})` : ""}${wanted.without.length ? `, without ${list(wanted.without.map(thing => thing.label))}` : ""}${size.words ? `, ${size.words}` : ""}, ${days.words}${days.outWords ? `, not ${days.outWords}` : ""}`;
  }
  function search() {
    const planning = found.length - past.length;
    if (!found.length && span.to < read.oldest()) return say(`Your History starts ${read.weekday(read.oldest())}, so there's nothing from before then.`);
    say(`I found ${plural(found.length, only ? only[3] : "entry", only ? undefined : "entries")}${what ? ` with ${what}` : ""}${size.words ? ` ${size.words}` : ""} ${days.given ? days.words : `from ${day(found[0]?.date || read.oldest())} on`}${planning ? `, ${planning === found.length ? "" : `${planning} of them `}still to come` : ""}.`);
    const parts = [now.spent ? `${money(now.spent)} spent` : "", now.got ? `${money(now.got)} in` : "", now.moves.length ? `${money(now.moves.reduce((all, item) => all + Math.abs(item.amount), 0))} in transfers` : ""].filter(Boolean);
    if (parts.length) say(`So far that's ${list(parts)}.`);
    const last = past[past.length - 1];
    if (last) say(`The last was ${last.title} on ${read.weekday(last.date)} (${money(last.amount)}).`);
    if (ahead.length) say(`The next${days.given ? " of them" : ""} is ${ahead[0].title} on ${read.weekday(ahead[0].date)} (${money(ahead[0].amount)}).`);
    if (what) { usualMonth(); also(); }
    figures.count = found.length;
  }
  function compare() {
    if (USUAL.test(said)) return usually(true);
    let [first, second] = one ? [read.before(span), { from: span.from, to: read.earlier(span.to, read.today) }] : [...days.spans].sort((a, b) => a.from - b.from), whole = null;
    // ("More than last month" is about now, against those days: as far into them as now is, and then all of them)
    if (one && days.given && span.to < read.today && AGAINST.test(said) && !PRIOR.test(said)) {
      const long = read.daysBetween(span.from, span.to) + 1;
      second = long > 360 ? { from: read.dateOf(read.today.getFullYear(), 0, 1), to: read.today } : span.from.getDate() === 1 && long > 27 && long < 32 ? { from: month.from, to: read.today } : { from: read.addDays(read.today, 1 - long), to: read.today };
      const into = read.addDays(span.from, read.daysBetween(second.from, second.to));
      first = { from: span.from, to: read.earlier(into, span.to) };
      if (+first.to < +span.to) whole = span;
    } else if (one && first.to < read.addDays(first.from, 40) && first.from.getDate() === 1 && second.to < span.to) whole = { from: first.from, to: read.addDays(span.from, -1) };
    if (!one) {
      // (A month against a year is that month of it, and only as far into each as today is into the later one)
      const long = ({ from, to }) => read.daysBetween(from, to) + 1;
      if (long(first) > 360 && long(second) < 32) first = { from: read.dateOf(first.from.getFullYear(), second.from.getMonth(), second.from.getDate()), to: read.addDays(read.dateOf(first.from.getFullYear(), second.from.getMonth(), second.from.getDate()), long(second) - 1) };
      if (second.from <= read.today && second.to > read.today) {
        const into = read.addDays(first.from, read.daysBetween(second.from, read.today));
        if (into < first.to) { whole = first; first = { from: first.from, to: into }; }
        second = { from: second.from, to: read.today };
      }
    }
    // (Only moved, or only came back, in the days that were asked about, and spent in the others: both are what was spent)
    const both = read.totals([first, second].flatMap(inDays).filter(mine));
    if (both.costs.length) moving = false;
    if (!asksIn && both.spent > both.got) income = false;
    compares = [second, first].map(item => when(item.from, item.to).replace(/^(from|on|in) /, "")).join(" against ");
    if (first.to < read.oldest()) {
      say(`Your History starts ${day(read.oldest())}, so there's nothing ${when(first.from, first.to)} to compare with.`);
      if (second.to >= read.oldest()) say(headline(read.totals(inDays(second).filter(mine)), when(second.from, second.to)));
      usualMonth();
      return;
    }
    if (wanted.things.length === 2 && !/\b(than|last|before|previous|usual|ago|to what|to when)\b/.test(said) && (one || !days.given)) {
      // (Two things in the same days: "gas vs groceries")
      const [a, b] = wanted.things.map(thing => ({ label: thing.label, amount: side(read.totals(past.filter(thing.test))) })), off = read.cents(a.amount - b.amount);
      say(`${a.label} came to ${money(a.amount)} and ${b.label} to ${money(b.amount)} ${shownDays}: ${off ? `${money(Math.abs(off))} more on ${off > 0 ? a.label : b.label}` : "the same"}.`);
      Object.assign(figures, { first: a.amount, second: b.amount });
      compared(); usualMonth(); yearSoFar();
      return;
    }
    const lists = [first, second].map(item => inDays(item).filter(mine)), [then, here] = lists.map(some => read.totals(some)), off = read.cents(side(here) - side(then));
    say(`${off ? `${off > 0 ? "More" : "Less"}, by ${money(Math.abs(off))}${side(then) ? ` (${Math.round(Math.abs(off) / side(then) * 100)}%)` : ""}` : "The same"}: ${money(side(here))}${income ? "" : on} ${when(second.from, second.to)}, and ${money(side(then))} ${when(first.from, first.to)}.`);
    Object.assign(figures, { first: side(then), second: side(here) });
    // What made the difference
    const was = new Map(read.byTitle(entriesOf(then)).map(item => [item.key, item])), is = new Map(read.byTitle(entriesOf(here)).map(item => [item.key, item]));
    const moved = [...new Set([...was.keys(), ...is.keys()])].map(key => ({ name: (is.get(key) || was.get(key)).name, by: read.cents((is.get(key)?.amount || 0) - (was.get(key)?.amount || 0)) })).filter(item => item.by).sort((a, b) => Math.abs(b.by) - Math.abs(a.by));
    if (moved.length > 1) say(`What changed the most: ${list(moved.slice(0, 3).map(item => `${item.name} (${money(Math.abs(item.by))} ${item.by > 0 ? "more" : "less"})`))}.`);
    if (whole) say(`Everything ${when(whole.from, whole.to)} came to ${money(side(read.totals(inDays(whole).filter(mine))))}.`);
    if (!income && !named) { const [a, b] = [then.kept, here.kept]; say(`Counting what came in, you ${b >= 0 ? "kept" : "were short"} ${money(Math.abs(b))}, and ${a >= 0 ? "kept" : "were short"} ${money(Math.abs(a))} before.`); }
    usualMonth();
    // (What's near it is about the days that were named)
    if (one && +second.from === +span.from) also();
    if (moved.length) cards.push({ type: "rows", title: "What Changed", rows: moved.map(item => ({ name: item.name, amount: item.by, note: item.by > 0 ? "more" : "less" })) });
  }
  function biggest() {
    const some = [...entriesOf(now.costs.length || now.gains.length ? now : coming)].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)), titles = read.byTitle(some), many = Math.min(details.count || 5, 20);
    if (!some.length) return say(`${upper(days.words)}, nothing ${income ? "came in" : "was spent"}.`);
    // (Nothing yet, early in the month: what's still to come, and the last whole month's)
    if (!now.costs.length && !now.gains.length) {
      const most = least ? "smallest" : "biggest", [next] = least ? some.slice(-1) : some, first = (a, b) => (least ? a <= b : a >= b);
      say(`Nothing ${income ? "has come in" : "is spent"}${what ? ` for ${what}` : ""} yet ${shownDays}. The ${most} still to come ${days.words} is ${next.title}, ${money(Math.abs(next.amount))} on ${read.weekday(next.date)}.`);
      const [back] = read.fullMonths(1), before = back && read.totals(inDays(back).filter(mine)), then = back && (!income && before.costs.length ? before.costs : entriesOf(before)).reduce((a, b) => (a && first(Math.abs(a.amount), Math.abs(b.amount)) ? a : b), null);
      if (then) say(`The ${most} ${when(back.from, back.to)} was ${then.title}, ${money(Math.abs(then.amount))} on ${read.weekday(then.date)}.`);
      Object.assign(figures, { [most]: 0, top: 0 });
      cards.push({ type: "entries", title: `The ${upper(most)}`, entries: (least ? [...some].reverse() : some).slice(0, many) });
      return;
    }
    // ("The lowest I spent", or the smallest deposit: from the other end, and the biggest after it)
    if (least) {
      const up = [...some].reverse(), [low] = up, alike = up.filter(item => item !== low && item.amount === low.amount).length, less = [...titles].reverse(), most = some[0];
      say(`The smallest ${income ? `deposit${what ? ` from ${what}` : ""}` : `single cost${what ? ` for ${what}` : ""}`} ${days.words} was ${low.title}, ${money(Math.abs(low.amount))} on ${read.weekday(low.date)}${alike ? `, and ${plural(alike, "other")} came to the same` : up.length > 1 ? `, then ${list(up.slice(1, Math.min(many, 4)).map(item => `${item.title} (${money(Math.abs(item.amount))})`))}` : ""}.`);
      if (less.length > 1) say(`Added up by title, the least ${income ? "came from" : "went to"} ${list(less.slice(0, 3).map(item => `${item.name} (${money(item.amount)}${item.count > 1 ? ` in ${item.count}` : ""})`))}.`);
      if (some.length > 1) say(`The biggest ${days.words} was ${most.title}, ${money(Math.abs(most.amount))} on ${read.weekday(most.date)}.`);
      Object.assign(figures, { smallest: Math.abs(low.amount), least: less[0].amount });
      say(headline(now, shownDays));
      cards.push({ type: "entries", title: "The Smallest", entries: up.slice(0, many) });
      if (less.length > 1) cards.push({ type: "rows", title: "By Title", rows: less.slice(0, many).map(item => ({ name: item.name, amount: item.amount, note: plural(item.count, "entry", "entries") })) });
      return;
    }
    const [first] = some, others = some.slice(1, Math.min(many, 4)), same = others.length > 0 && others.every(item => item.key === first.key && item.amount === first.amount), single = `The biggest ${income ? `deposit${what ? ` from ${what}` : ""}` : `single cost${what ? ` for ${what}` : ""}`} ${days.words} was ${first.title}, ${money(Math.abs(first.amount))} on ${read.weekday(first.date)}`;
    const added = titles.length > 1 ? `Added up by title, the most ${income ? "came from" : "went to"} ${list(titles.slice(0, 3).map(item => `${item.name} (${money(item.amount)}${item.count > 1 ? ` in ${item.count}` : ""})`))}.` : "";
    // (The same title over and over isn't a list of the biggest things: rent, rent, and rent)
    if (added && (MOST.test(said) || new Set(some.slice(0, many).map(item => item.key)).size * 2 <= many)) { say(added); say(`${single}.`); } else {
      say(`${single}${same ? `, and ${plural(some.filter(item => item !== first && item.amount === first.amount).length, "other")} came to the same` : some.length > 1 ? `, then ${list(some.slice(1, Math.min(many, 4)).map(item => `${item.title} (${money(Math.abs(item.amount))})`))}` : ""}.`);
      say(added);
    }
    Object.assign(figures, { biggest: Math.abs(first.amount), top: titles[0]?.amount || 0 });
    say(`${income ? "All the deposits" : "Everything spent"} ${shownDays} came to ${money(side(now))}, so ${titles[0].name} was ${share(titles[0].amount, read.sum(titles))}% of it.`);
    compared();
    cards.push({ type: "entries", title: "The Biggest", entries: some.slice(0, many) });
    if (titles.length > 1) cards.push({ type: "rows", title: "By Title", rows: titles.slice(0, many).map(item => ({ name: item.name, amount: item.amount, note: plural(item.count, "entry", "entries") })) });
  }
  function whereItWent() {
    say(headline(now, shownDays));
    top(now.costs, "The most went to");
    const parts = byWave();
    kept(); compared(); planned();
    const titles = read.byTitle(now.costs);
    figures.top = titles[0]?.amount || 0;
    cards.push({ type: "rows", title: "Where It Went", rows: titles.slice(0, 12).map(item => ({ name: item.name, amount: item.amount, note: `${share(item.amount, now.spent)}%` })) });
    if (parts.length) cards.push({ type: "graph.spectrum" });
  }
  // (against: "more than usual", so what a usual month had come to by now says it first)
  function usually(against = false) {
    const found2 = usualMonth("");
    if (!found2) { say(`There isn't a whole month of History yet to say what's usual. So far:`); say(headline(now, shownDays)); return; }
    const { middle, months } = found2, newest = read.fullMonths(6), monthly = one && days.given && +span.from !== +month.from && span.from.getDate() === 1 && read.daysBetween(span.from, span.to) < 31;
    if (against) {
      const into = read.daysBetween(month.from, read.today), by = monthly ? middle : middleOf(newest.map(item => side(read.totals(inDays({ from: item.from, to: read.earlier(read.addDays(item.from, into), item.to) }).filter(mine))))), here = side(monthly ? now : read.totals(inDays({ from: month.from, to: read.today }).filter(mine))), off = read.cents(here - by);
      say(`${off ? `${off > 0 ? "More" : "Less"} than usual, by ${money(Math.abs(off))}` : "The same as usual"}: ${money(here)}${income ? "" : on} ${monthly ? shownDays : when(month.from, read.today)}, and ${monthly ? "a usual month is" : "by this day of a usual month it's"} about ${money(by)}.`);
      Object.assign(figures, { first: by, second: here });
    }
    say(`${what ? `${what} is` : income ? "What comes in is" : "You usually spend"} about ${money(middle)} a month, or ${money(middle * 12 / 52)} a week (the middle of the last ${plural(months.length, "whole month")}).`);
    if (months.length > 1) { const low = Math.min(...months), high = Math.max(...months); say(`It went from ${money(low)} (${read.monthName(newest[months.indexOf(low)].from)}) to ${money(high)} (${read.monthName(newest[months.indexOf(high)].from)}), and averages ${money(figures.average)}.`); }
    const here = side(read.totals(inDays({ from: month.from, to: read.today }).filter(mine)));
    if (!against) say(`This month so far: ${money(here)}.`);
    pace(true);
    if (!named && !income) { const some = read.byTitle(newest.flatMap(item => read.totals(inDays(item)).costs)); say(`The most goes to ${list(some.slice(0, 3).map(item => `${item.name} (${money(item.amount / newest.length)} a month)`))}.`); }
    also();
    cards.push({ type: "rows", title: "Month By Month", rows: months.map((amount, at) => ({ name: read.monthName(newest[at].from), amount })) });
  }
  // What a month comes to if the rest of it goes like a usual one: so far, what's planned, and everyday spending for the days left
  function pace(short = false) {
    const whole = short ? month : span, gone = read.daysBetween(whole.from, read.today) + 1, left = read.daysBetween(read.today, whole.to);
    if (left < 1 || whole.from > read.today) return;
    const some = inDays({ from: whole.from, to: read.today }).filter(mine), rest = inDays({ from: read.addDays(read.today, 1), to: whole.to }).filter(mine);
    const own = side(read.totals(some.filter(item => !item.recurring && !item.sheet))), soon = side(read.totals(rest)), here = side(read.totals(some)), end = read.cents(here + soon + own / gone * left);
    const line = `At this pace it comes to about ${money(end)} by ${day(whole.to)}: ${money(here)} so far, ${money(soon)} planned, and about ${money(own / gone)} a day of everything else for the ${plural(left, "day")} left.`;
    figures.pace = end;
    if (short) return own ? say(line) : undefined;
    say(line); usualMonth(); compared(); if (!named) { top(); kept(); } else also();
  }
  function savingsRate() {
    // (What went to an Equity account from In Bank, less what came back)
    const moved = read.cents(every.filter(item => item.date <= read.today && item.type === "transfer" && item.account && !item.from).reduce((all, item) => all - item.amount, 0)), future = read.waves().find(item => /future|saving/i.test(item.name));
    const rate = share(every2.kept, every2.got);
    if (!every2.got) say(`${first(shownDays)}, nothing came in, so there's no share to work out.`);
    else say(every2.kept >= 0 ? `${first(shownDays)}, you kept ${rate}% of what came in: ${money(every2.kept)} of ${money(every2.got)}.` : `${first(shownDays)}, you spent more than came in: ${money(every2.spent)} out and ${money(every2.got)} in.`);
    Object.assign(figures, { rate, kept: every2.kept, moved });
    if (moved) say(`${money(Math.abs(moved))} ${moved > 0 ? "went into" : "came out of"} your Equity accounts${every2.got && moved > 0 ? ` (${share(moved, every2.got)}%)` : ""}.`);
    if (future) { const some = read.totals(every.filter(item => item.date <= read.today && item.wave === future.id)).spent; if (some) say(`${future.name} came to ${money(some)}${every2.got ? ` (${share(some, every2.got)}%)` : ""}.`); }
    const months = read.fullMonths(6).map(item => ({ ...item, ...read.totals(inDays(item)) })).filter(item => item.got);
    if (months.length) { const got = read.sum(months, item => item.got), left = read.sum(months, item => item.kept); say(`Over the last ${plural(months.length, "whole month")}, it's ${share(left, got)}% (${money(left / months.length)} a month).`); figures.overall = share(left, got); }
    say("A common goal is 20%, for saving and paying debt down together.");
    if (months.length) cards.push({ type: "rows", title: "Kept Each Month", rows: months.map(item => ({ name: read.monthName(item.from), amount: item.kept, note: `${share(item.kept, item.got)}%` })) });
  }
  function wavelengths() {
    const parts = byWaveFigures(), whole = parts.reduce((all, item) => all + item.amount, 0), mineToo = parts.filter(item => !wanted.things.length || wanted.things.some(thing => thing.id === item.id));
    if (wave) {
      say(`${wave.label} came to ${money(now.spent)} ${shownDays} (${plural(now.costs.length, "entry", "entries")}), ${share(now.spent, every2.spent)}% of everything spent.`);
      for (const limit of limits) say(limitLine(limit));
      const max = read.waveMax(wave.id, now.spent, read.cents(whole)); if (max.max) say(`Against its max: ${max.words}.`);
      top(now.costs); planned(); compared(); usualMonth();
      return;
    }
    if (named) { say(headline(now, shownDays)); const on2 = [...new Set(now.costs.map(item => item.wave))].map(id => read.waves().find(item => item.id === id)?.name || "no wavelength"); if (on2.length && what) say(`${what} is on ${list(on2)}.`); compared(); usualMonth(); also(); return; }
    say(mineToo.length ? `${list(mineToo.map(item => `${item.name} came to ${money(item.amount)} (${share(item.amount, whole)}%)`))} ${shownDays}.` : `Nothing was spent ${shownDays}.`);
    figures.waves = Object.fromEntries(mineToo.map(item => [item.id, item.amount]));
    for (const limit of limits) say(limitLine(limit));
    for (const item of mineToo.filter(part => part.id !== "none").slice(0, 3)) { const some = read.byTitle(now.costs.filter(line => line.wave === item.id)); if (some.length) say(`The most on ${item.name}: ${list(some.slice(0, 2).map(line => `${line.name} (${money(line.amount)})`))}.`); }
    const loose = parts.find(item => item.id === "none"); if (loose) say(`${money(loose.amount)} isn't on a wavelength yet.`);
    kept();
    cards.push({ type: "graph.spectrum" });
  }
  function byWaveFigures() { return [...read.waves(), { id: "none", name: "Undefined" }].map(item => ({ ...item, amount: read.totals(every.filter(line => line.date <= read.today && line.wave === item.id)).spent })).filter(item => item.amount > 0); }
  function limitLine(limit) { const left = read.cents(limit.limit - limit.used); return `The goal for ${limit.name}: ${read.limitWords(limit)}, so ${left >= 0 ? `${money(left)} is left` : `it's ${money(-left)} over`}.`; }
  // (The tracker adds up whole stretches, so days left out split it, and the stretches between them are added together)
  function tracked(from, to) {
    if (!days.outWords) return read.tracked(from, to);
    const found = new Map();
    let start = null;
    for (let date = from; date <= read.addDays(to, 1); date = read.addDays(date, 1)) {
      if (date <= to && !days.leaves(date)) { start ||= date; continue; }
      if (start) for (const [index, row] of read.tracked(start, read.addDays(date, -1))) {
        const all = found.get(index) || { total: 0, parts: new Map() };
        for (const part of row.parts.values()) all.parts.set(part.name, { ...part, total: read.cents((all.parts.get(part.name)?.total || 0) + part.total) });
        found.set(index, { ...all, total: read.cents(all.total + row.total) });
      }
      start = null;
    }
    return found;
  }
  function tracker() {
    const from = span.from, to = span.to, those = `${when(from, to)}${days.outWords ? `, but not ${days.outWords}` : ""}`, sums = tracked(from, to), rows = read.trackerRows().map(row => ({ ...row, total: sums.get(row.index)?.total || 0, parts: [...(sums.get(row.index)?.parts.values() || [])].filter(part => part.total) }));
    const own = rows.filter(row => !row.auto), asked2 = rows.filter(row => wanted.things.some(thing => thing.row === row.name) || details.words.some(word => word === row.name.toLowerCase()));
    // (The tracker counts what's planned in its days too, so how much of a total is still to come is said)
    const soFar = to > read.today ? tracked(from, read.earlier(read.today, to)) : null;
    const through2 = (row, total, title = "") => { const then = soFar?.get(row.index), was = (title ? [...(then?.parts.values() || [])].find(part => part.name === title)?.total : then?.total) || 0, left = read.cents(total - was); if (soFar && left) say(`${row.auto ? "Costs count" : "That counts"} what's planned through ${day(to)}: ${money(was)} so far, and ${money(left)} still to come.`); };
    // (A title that's on a row: how much of the row it is)
    const inside = asked2.length || !wanted.things.length ? [] : own.flatMap(row => row.parts.filter(part => wanted.things.some(thing => thing.kind !== "wave" && thing.test({ key: part.name.toLowerCase(), amount: part.total, type: "regular", account: "", from: "" }))).map(part => ({ row, part })));
    if (inside.length) { for (const { row, part } of inside.slice(0, 3)) say(`${part.name} comes to ${money(part.total)} on the tracker ${those}, in the ${row.name} row (${money(row.total)} in all).`); through2(inside[0].row, inside[0].part.total, inside[0].part.name); figures.part = inside[0].part.total; } else if (wanted.things.length && !asked2.length) say(`${what} isn't on a row of the tracker.`);
    if (asked2.length) for (const row of asked2) { say(`${row.name} comes to ${money(row.total)} on the tracker ${those}${row.parts.length ? `: ${list(row.parts.slice(0, 4).map(part => `${part.name} (${money(part.total)})`))}` : ""}.`); through2(row, row.total); figures.row = row.total; } else if (own.length) say(`On the tracker ${those}: ${list([...own].sort((a, b) => Math.abs(b.total) - Math.abs(a.total)).slice(0, 5).map(row => `${row.name} ${money(row.total)}`))}.`);
    else say(`The tracker has no rows of your own yet. New Row, in the tracker's window, adds one that counts the titles you pick.`);
    const auto = (name) => rows.find(row => row.auto && row.name.toLowerCase() === name)?.total;
    say(`In all, Costs come to ${money(auto("costs") || 0)} and Gains to ${money(auto("gains") || 0)}${auto("transfers") ? `, with ${money(auto("transfers"))} in Transfers` : ""}.`);
    const costs = rows.find(row => row.auto && row.name.toLowerCase() === "costs"); if (costs && !asked2.length && !inside.length) through2(costs, costs.total);
    const loose = rows.find(row => row.auto && row.name.toLowerCase() === "undefined"); if (loose?.parts.length && own.length) say(`${money(loose.total)} isn't on any row: the most is ${list(loose.parts.slice(0, 3).map(part => `${part.name} (${money(part.total)})`))}.`);
    cards.push({ type: "rows", title: "The Tracker", rows: (asked2.length ? asked2.flatMap(row => row.parts.map(part => ({ name: part.name, amount: part.total }))) : rows.map(row => ({ name: row.name, amount: row.total }))).slice(0, 20) });
  }
  // Charges that look entered or charged twice, ones far above what that title usually comes to, and prices that went up
  function oddOnes() {
    // (Two spans' entries are different objects, so one is told from another by what it says)
    const some = now.costs, twice = [], alike = (a, b) => a.key === b.key && +a.date === +b.date && a.amount === b.amount;
    some.forEach((item, at) => { const other = some.slice(at + 1).find(next => next.key === item.key && next.amount === item.amount && read.daysBetween(item.date, next.date) <= 3 && !(item.recurring && next.recurring)); if (other) twice.push([item, other]); });
    const all = read.totals(read.entries(read.addMonths(read.today, -12), read.today)).costs, high = some.filter(item => { const own = all.findIndex(other => alike(other, item)), same = all.filter((other, at) => other.key === item.key && at !== own).map(other => -other.amount).sort((a, b) => a - b); return same.length > 3 && -item.amount >= 2 * same[Math.floor(same.length / 2)] && -item.amount - same[Math.floor(same.length / 2)] >= 20; });
    // (New: a title's first charge, once there's enough History before it to know)
    const recent = read.addDays(read.today, -29), known = new Set(), fresh = [];
    for (const item of all) { if (!known.has(item.key) && item.date >= recent && item.amount <= -20 && some.some(other => alike(other, item)) && read.oldest() <= read.addDays(recent, -30)) fresh.push(item); known.add(item.key); }
    say(twice.length ? `${plural(twice.length, "charge")}${on} could be doubled ${shownDays}: ${list(twice.slice(-3).map(([item, other]) => `${item.title}, ${money(-item.amount)} on ${+item.date === +other.date ? `${day(item.date)}, twice` : `${day(item.date)} and ${day(other.date)}`}`))}.` : `Nothing${on} looks entered twice ${shownDays}.`);
    if (size.words && some.length) say(`What's ${size.words}: ${list(some.slice(-4).map(item => `${item.title} (${money(-item.amount)} on ${day(item.date)})`))}.`);
    if (high.length) say(`Higher than usual: ${list(high.slice(-3).map(item => `${item.title} (${money(-item.amount)} on ${day(item.date)})`))}.`);
    if (fresh.length) say(`New in the last 30 days: ${list(fresh.slice(-3).map(item => `${item.title} (${money(-item.amount)} on ${day(item.date)})`))}.`);
    say("I only see what's in your budget, so check your bank or card's own list for a charge that isn't here.");
    Object.assign(figures, { twice: twice.length, high: high.length, fresh: fresh.length });
    const show = [...new Set([...twice.flat(), ...high, ...fresh])].sort((a, b) => b.date - a.date);
    if (show.length) cards.push({ type: "entries", title: "Worth A Look", entries: show });
  }
  // Days that are all still ahead: what's planned in them
  // "When was I last paid", "my last deposit": the day, with nothing named but which way the money went
  function lastOne() {
    const some = income ? now.gains : now.costs, last = some[some.length - 1], sameDay = some.filter(item => +item.date === +last.date), next = (income ? coming.gains : coming.costs)[0];
    // (The last payday, when that's what's asked and something else came in after it)
    const payday = income && /\b(paid|pay ?check|payday)\b/.test(said) ? read.paydays(read.oldest(), read.today).pop() : null;
    if (payday && +payday !== +last.date) say(`Your last payday was ${read.weekday(payday)}, ${read.away(payday)}.`);
    say(`The last ${income ? "money in" : "cost"} was ${read.weekday(last.date)}, ${read.away(last.date)}: ${list(sameDay.slice(-3).map(item => `${item.title} (${money(Math.abs(item.amount))})`))}.`);
    if (next) say(`The next is ${read.weekday(next.date)}: ${next.title} (${money(Math.abs(next.amount))}).`);
    figures.last = payday || last.date;
    usualMonth();
  }
  function allAhead() {
    const limit = read.addMonths(read.today, 24);
    if (one && span.to > limit && !size.words && !moving) return yearsAhead(limit);
    const some = entriesOf(coming), other = income ? coming.spent : coming.got;
    say(`${money(side(coming))} is planned${on} ${days.words} (${plural(some.length, "entry", "entries")}).`);
    figures.planned = side(coming);
    if (some.length > 1) say(`The biggest: ${list(read.byTitle(some).slice(0, 3).map(item => `${item.name} (${money(item.amount)})`))}.`);
    if (other) say(`${money(other)} is planned to ${income ? "go out" : "come in"} then too.`);
    say("That's only what's already on your calendar: what you haven't added yet isn't in it.");
    usualMonth(); also();
    cards.push({ type: "entries", title: what || "Planned", entries: some });
  }
  // Days past the two years entries are worked out for: those two, and then the recurring entries as they are now
  function yearsAhead(limit) {
    // (Entries are worked out for 730 days, which can be a day short of two years)
    limit = read.earlier(limit, read.addDays(read.today, 730));
    const until = read.earlier(span.to, read.addMonths(read.today, 600)), sign = income ? 1 : -1, near2 = side(coming), rows = read.recurring().filter(row => row.type !== "transfer" && row.amount * sign > 0 && wanted.test({ key: row.key, amount: row.amount, type: row.type, account: row.account, from: "", wave: row.wave, recurring: true }));
    const from = read.later(span.from, read.addDays(limit, 1)), further = read.sum(rows, row => Math.abs(row.amount) * row.days(from, until).length), total = read.cents(near2 + further), years = (read.daysBetween(span.from, until) + 1) / 365.25;
    say(`About ${money(total)} is planned to ${income ? "come in" : "go out"}${what ? ` ${income ? "from" : "for"} ${what}` : ""} ${when(span.from, until)}, or ${money(total / years)} a year.`);
    say(`That counts every ${income ? "deposit" : "cost"} planned in the next 2 years, and then your recurring ones as they are now.`);
    if (rows.length) say(`They're ${list([...rows].sort((a, b) => Math.abs(b.monthly) - Math.abs(a.monthly)).slice(0, 4).map(row => `${row.title} (${money(Math.abs(row.amount))} ${row.often.toLowerCase()})`))}.`);
    say(income ? "A raise, a new job, or hours that change would all change it." : "Everyday costs you add by hand aren't in it, and prices go up.");
    Object.assign(figures, { planned: total, year: read.cents(total / years) });
    usualMonth();
  }
  function prices() {
    const some = read.totals(read.entries(read.oldest(), read.today).filter(item => mine(item))), titles = read.byTitle(entriesOf(some));
    let told = 0;
    for (const title of titles.slice(0, 3)) {
      const each = entriesOf(some).filter(item => item.key === title.key), steps = each.filter((item, at, all) => !at || item.amount !== all[at - 1].amount);
      if (!steps.length) continue;
      // (Something that's a new amount most times has no price: what it came to lately, against when it started)
      if (steps.length > 4 && steps.length > each.length / 2) {
        const many = Math.min(5, Math.floor(each.length / 2)), mean = (part) => read.cents(part.reduce((all, item) => all + Math.abs(item.amount), 0) / part.length), was = mean(each.slice(0, many)), lately = mean(each.slice(-many)), off = read.cents(lately - was);
        say(`${title.name} isn't the same each time: the last ${many} averaged ${money(lately)}, and the first ${many} (from ${day(each[0].date)}) ${money(was)}${off ? `, so ${money(Math.abs(off))} ${off > 0 ? "more" : "less"}` : ""}.`);
        if (!told++) Object.assign(figures, { first: was, last: lately });
        continue;
      }
      const first = steps[0], last = steps[steps.length - 1], off = read.cents(Math.abs(last.amount) - Math.abs(first.amount));
      say(steps.length === 1 ? `${title.name} has been ${money(Math.abs(first.amount))} every time since ${day(first.date)}.` : `${title.name} was ${money(Math.abs(first.amount))} on ${day(first.date)} and is ${money(Math.abs(last.amount))} since ${day(last.date)}: ${off ? `${money(Math.abs(off))} ${off > 0 ? "more" : "less"}` : "back to the same"}${steps.length > 2 ? `, after ${plural(steps.length - 1, "change")}` : ""}.`);
      if (!told++) Object.assign(figures, { first: Math.abs(first.amount), last: Math.abs(last.amount), changes: steps.length - 1 });
    }
    compared(); usualMonth(); also();
  }
  function spread() {
    const back = days.given ? past : read.entries(read.later(read.oldest(), read.addMonths(month.from, -6)), read.today).filter(mine), some = entriesOf(read.totals(back)), NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const rows = [];
    for (const item of some) { const name = WEEKDAY.test(said) ? NAMES[item.date.getDay()] : read.monthName(item.date), known = rows.find(row => row.name === name); if (known) known.amount += Math.abs(item.amount); else rows.push({ name, amount: Math.abs(item.amount), at: item.date }); }
    if (!rows.length) return say(`Nothing ${verb}${on} ${shownDays}.`);
    // (A month that isn't whole is no lowest one)
    const whole = WEEKDAY.test(said) ? rows : rows.filter(row => read.fullMonths(24).some(item => read.monthName(item.from) === row.name)), most = rows.reduce((a, b) => (b.amount > a.amount ? b : a)), least = whole.length ? whole.reduce((a, b) => (b.amount < a.amount ? b : a)) : most;
    say(`${most.name} is the highest${on}, at ${money(most.amount)}${least !== most ? `, and ${least.name} the lowest, at ${money(least.amount)}` : ""} (since ${day(some[0].date)}).`);
    figures.most = read.cents(most.amount);
    say(headline(now, shownDays)); usualMonth(); compared();
    cards.push({ type: "rows", title: WEEKDAY.test(said) ? "By Day Of The Week" : "Month By Month", rows: rows.map(({ name, amount }) => ({ name, amount: read.cents(amount) })) });
  }
}

// The kinds of entries a search can be for: what he calls them, the words, which they are, and one of them
const KINDS = [
  ["Recurring bills", /\b(bills?|subscriptions?)\b/, (one) => one.recurring && one.amount < 0 && one.type !== "transfer", "bill"], ["Transfers", /\btransfers?\b/, (one) => one.type === "transfer", "transfer"],
  ["Costs", /\b(costs?|expenses?|charges?|purchases?|spent|bought)\b/, (one) => one.amount < 0 && one.type !== "transfer", "cost"], ["Money in", /\b(income|deposits?|paychecks?|paid me|came in)\b/, (one) => one.amount > 0 && one.type !== "transfer", "deposit"]
];
const USUAL = /\b(usual|usually|normal|normally|typical|typically|average)\b/, PRIOR = /\b(before|prior|previous)\b/, AGAINST = /\b(than|versus|vs|against|compared|compare|up from|down from|different)\b/;
const middleOf = (list) => { const sorted = [...list].sort((a, b) => a - b), at = sorted.length / 2; return sorted.length % 2 ? sorted[Math.floor(at)] : (sorted[at - 1] + sorted[at]) / 2; };

// "over $100", "between 50 and 100", "exactly $15.49": which entries' amounts a question asks for, either way they went
function sizeOf({ money: amounts }, read) {
  const [one] = amounts;
  if (!one) return { words: "", test: () => true };
  const low = Math.abs(one.value), { money } = read;
  if (one.upTo !== undefined) return { words: `between ${money(low)} and ${money(Math.abs(one.upTo))}`, test: (entry) => Math.abs(entry.amount) >= low && Math.abs(entry.amount) <= Math.abs(one.upTo) };
  if (one.bound) return { words: `${one.bound === "over" ? "over" : "under"} ${money(low)}`, test: (entry) => (one.bound === "over" ? Math.abs(entry.amount) > low : Math.abs(entry.amount) < low) };
  const room = one.about ? Math.max(1, low * 0.1) : Number.isInteger(low) ? 0.995 : 0.004;
  return { words: `${one.about ? "about" : "of"} ${money(low)}`, test: (entry) => Math.abs(Math.abs(entry.amount) - low) <= room };
}
