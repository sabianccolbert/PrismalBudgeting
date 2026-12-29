// The business: what it took in, what it spent, and what's left, with the days before to compare; its owners, its assets, what
// may be deductible so far, and its best month. A budget with Business Mode off has no profit of its own, so side work is
// found by its titles there. (See Bob/Budget.js for what a tool is given and gives back.)

const SECTIONS = [
  { id: "deductible", name: "What May Be Deductible", words: ["deductible", "deduct", "deductions", "deduction", "write off", "write offs", "written off", "schedule c", "line"] },
  { id: "owners", name: "Owners' Money In And Out", words: ["distribution", "distributions", "contribution", "contributions", "contributed", "contribute", "owner", "owners", "draw", "draws", "capital"] },
  { id: "assets", name: "Business Assets", words: ["asset", "assets"] },
  { id: "best", name: "Best And Slowest Months", words: ["best month", "worst month", "slowest month", "best months", "busiest month", "slow month", "by month", "each month", "every month", "month by month"] },
  { id: "revenue", name: "Business Revenue", words: ["revenue", "revenues", "sales", "took in", "take in", "brought in", "bring in", "income", "gross"] },
  { id: "expenses", name: "Business Expenses", words: ["expense", "expenses", "cost", "costs", "costing", "spend", "spent", "spending", "paid out"] }
];
const PROFIT = /\b(profits?|net|left|after|minus|less|cover(ed|s)?|offset|versus|vs|against|difference|compared?|made|make|making|pay (off|out)|paid for|break even|in the (black|red)|lose|losing|lost)\b/;
// Words that are the business, not something it bought or sold
const ITSELF = /\b(business(es)?|compan(y|ies)|shops?|store|llc|studio|agency|side (hustle|gig|business|work|job)|hustle|gigs?|profits?|revenues?|sales|net|gross|expenses?|costs?|assets?|distributions?|contributions?|owners?|draws?|capital|income|earnings|account|deductible|deductions?|write ?offs?|schedule c|best|worst|slowest|busiest|months?|supplies and materials|clients?)\b/gi;
const SIDE = /\b(side|gigs?|hustle|freelanc\w*|tips?|sales?|sold|etsy|ebay|craft|market|client|invoice|commissions?|deliver\w*|doordash|uber|lyft|tutoring|babysit\w*|lawn|mowing|cleaning|repairs?)\b/i;

export function run(details, { asked, read, named }) {
  const said = asked.toLowerCase(), { today, money, day, list, plural, few, cents, sum, addDays, share } = read, business = read.business();
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const yearStart = read.dateOf(today.getFullYear(), 0, 1), yesterday = addDays(today, -1);
  const picked = named(SECTIONS).map(one => one.id), both = picked.includes("revenue") && picked.includes("expenses"), owner = read.named(business.owners, asked), first = picked.find(id => !["revenue", "expenses"].includes(id)) || (owner.length ? "owners" : "") || (both || (PROFIT.test(said) && !/\b(total|all|list|what were|what are|the) (the )?(business )?(costs|expenses|revenue)\b(?!.*\b(minus|after|versus|vs|against|cover\w*)\b)/.test(said)) ? "" : picked[0] || "");
  // Which days: the ones asked for, or this month so far (the year so far, for what's deductible, the owners, and assets)
  const usual = ["deductible", "owners", "assets"].includes(first) || today.getDate() < 3 ? { from: yearStart, to: today } : { from: read.thisMonth().from, to: today };
  // ("What's left after rent and gas" takes them off, and isn't the days after rent)
  const less = details.dates.filter(one => !one.out && /^(after|before) (?!the \d)/i.test(one.said) && details.names.concat(read.known().names).some(name => one.said.toLowerCase().endsWith(name.name.toLowerCase())));
  const time = read.period(details.dates.filter(one => !less.includes(one)), usual), span = { from: time.spans.reduce((all, one) => read.earlier(all, one.from), time.spans[0].from), to: time.spans.reduce((all, one) => read.later(all, one.to), time.spans[0].to) };
  const when = read.when(span.from, span.to), names = [...new Set([...less.map(one => one.said.replace(/^(after|before) /i, "")), ...details.words].map(word => word.toLowerCase().replace(ITSELF, " ").replace(/\s+/g, " ").trim()).filter(Boolean))];
  const parts = names.length ? read.about({ text: asked, words: names, names: details.names, out: [] }) : { things: [], label: "", missing: [] };
  const ABOUT = { "": "profit", revenue: "revenue", expenses: "expenses", owners: "owners", assets: "assets", deductible: "possible deductions", best: "months" };
  let understood = `The business's ${ABOUT[first]}${first === "best" ? "" : `, ${when}`}`;

  if (!business.on) { off(); return done(); }

  const now = business.between(span.from, span.to), listed = (id) => read.byTitle(now.entries[id].map(one => ({ ...one, amount: one.amount }))), costs = -now.expenses;
  Object.assign(figures, { from: span.from, to: span.to, revenue: now.revenue, expenses: costs, profit: now.profit });
  const result = (profit) => (profit < 0 ? `lost ${money(-profit)}` : `made ${money(profit)}`), started = span.from <= yesterday;
  ({ "": profit, revenue, expenses, owners, assets, deductible, best })[first]();

  // What it made, and out of what
  function profit() {
    if (!started) say(`The business's figures count the days before today, so there's nothing in them ${when} yet.`);
    else say(now.revenue || costs ? `The business ${result(now.profit)} ${when}: ${money(now.revenue)} came in, and ${money(costs)} went out.` : `Nothing came in or went out for the business ${when}.`);
    some(); compare(now.profit, (one) => one.profit, "profit"); biggest(); soFar();
  }
  function revenue() {
    const from = listed("revenue").filter(one => one.amount);
    say(now.revenue ? `The business took in ${money(now.revenue)} ${when}.` : `Nothing came in for the business ${when}.`);
    some(); if (from.length) { say(`Most of it is from ${few(from, 3, one => `${one.name} (${money(one.amount)})`)}.`); cards.push({ type: "rows", title: "Revenue By Title", rows: from.slice(0, 8).map(one => ({ name: one.name, amount: one.amount, note: plural(one.count, "time") })) }); }
    compare(now.revenue, (one) => one.revenue, "revenue"); if (costs) say(`After ${money(costs)} of expenses, it ${result(now.profit)}.`);
  }
  function expenses() {
    say(costs ? `The business spent ${money(costs)} ${when}.` : `Nothing went out as an expense ${when}.`);
    some(); biggest(); compare(costs, (one) => -one.expenses, "expenses"); if (now.revenue) say(`That's ${share(costs, now.revenue)}% of the ${money(now.revenue)} it took in.`);
  }
  function biggest() {
    const those = listed("expenses").filter(one => one.amount); if (!those.length) return;
    say(those.length === 1 ? `All of the expenses are ${those[0].name} (${money(those[0].amount)}).` : `The biggest expenses were ${few(those, 3, one => `${one.name} (${money(one.amount)})`)}.`);
    cards.push({ type: "rows", title: "Expenses By Title", rows: those.slice(0, 8).map(one => ({ name: one.name, amount: -one.amount, note: plural(one.count, "time") })) });
  }
  // What it named: "after gas and permits"
  function some() {
    if (!parts.things.length) return;
    const mine = (id) => now.entries[id].filter(one => parts.things.some(thing => thing.test({ ...one, type: "regular" }))), out = mine("expenses"), came = mine("revenue"), spent = -sum(out), got = sum(came); if (spent) figures.named = spent; else if (got) figures.named = got;
    if (spent) say(`${parts.label} came to ${money(spent)} of the expenses, ${plural(out.length, "entry", "entries")}.`);
    if (got) say(`${parts.label} brought in ${money(got)}, ${plural(came.length, "entry", "entries")}.`);
  }
  function compare(amount, of, what) {
    const back = read.before(span); if (!started || back.from < read.oldest() || span.to > today && span.from.getMonth() !== today.getMonth()) return;
    const then = of(business.between(back.from, back.to)); if (!then) return;
    const more = cents(amount - then); say(more ? `That's ${money(Math.abs(more))} ${more > 0 ? "more" : "less"} ${what} than ${read.when(back.from, back.to)}.` : `That's the same ${what} as ${read.when(back.from, back.to)}.`);
  }
  function soFar() {
    if (+span.from === +yearStart || yearStart > yesterday || lines.length > 4) return;
    const year = business.between(yearStart, today); figures.year = year.profit; if (year.revenue || year.expenses) say(`So far in ${today.getFullYear()}, it has ${result(year.profit)}${read.oldest() > yearStart ? `, from ${day(read.oldest())} on` : ""}.`);
  }

  // What each owner put in and took out
  function owners() {
    const who = owner.length ? owner : business.owners, only = /\bcontribut/.test(said) ? "gains" : /\bdistribut|\bdraws?\b/.test(said) ? "costs" : "";
    if (!who.length) { say("This business has no owners set up yet. Business, in the menu, is where they're added."); return; }
    const each = who.map(one => ({ ...one, put: now.totals[one.id].gains, took: -now.totals[one.id].costs || 0 })), put = sum(each, one => one.put), took = sum(each, one => one.took); Object.assign(figures, { put, took });
    for (const one of each.slice(0, 3)) say(one.put || one.took ? `${one.name} ${only === "gains" ? `put in ${money(one.put)}` : only === "costs" ? `took out ${money(one.took)}` : `put in ${money(one.put)} and took out ${money(one.took)}`} ${when}.` : `${one.name} put in and took out nothing ${when}.`);
    if (each.length > 1) say(`Together the owners put in ${money(put)} and took out ${money(took)}.`);
    if (only && lines.length < 4) { const other = only === "gains" ? took : put; if (other) say(`${only === "gains" ? "Distributions" : "Contributions"} came to ${money(other)} in those days.`); }
    say("An owner's money in or out isn't profit: it only changes what the business holds.");
    const all = who.flatMap(one => now.entries[one.id]); if (all.length) cards.push({ type: "entries", title: "Contributions And Distributions", entries: all.slice(0, 12) });
  }

  // What it owns, by what was paid
  function assets() {
    const ever = business.between(read.oldest(), span.to), all = ever.entries.assets; Object.assign(figures, { bought: now.assetsBought, value: ever.assetValue });
    say(all.length ? `The business's assets are at ${money(ever.assetValue)}, by what was paid for them and written off since ${day(read.oldest())}.` : "Nothing is down as an asset of the business yet. An entry's Asset type puts it there.");
    if (now.assetsBought) say(`It bought ${money(now.assetsBought)} of them ${when}.`);
    if (all.length) { say(`What they are: ${few(read.byTitle(all), 4, one => one.name)}.`); cards.push({ type: "entries", title: "Business Assets", entries: all.slice(0, 12) }); }
  }

  // Its costs by Schedule C's lines, and the ones with no line picked
  function deductible() {
    const by = new Map(), open = []; let mine = 0;
    for (const one of listed("expenses")) { const line = business.lineOf(one.name); if (line === "personal") mine += one.amount; else if (line) by.set(line, cents((by.get(line) || 0) + one.amount)); else open.push(one); }
    const sorted = [...by].sort((a, b) => b[1] - a[1]), total = cents(sorted.reduce((all, one) => all + one[1], 0)), waits = sum(open); Object.assign(figures, { deductible: total, open: waits });
    if (!costs) { say(`The business has no expenses ${when}, so there's nothing to deduct yet.`); return; }
    say(sorted.length ? `${money(total)} of the business's expenses ${when} have a line on Schedule C.` : `None of the business's ${money(costs)} of expenses ${when} have a line on Schedule C yet.`);
    if (sorted.length) { say(`The biggest lines are ${few(sorted, 3, ([line, amount]) => `${business.lines.get(line)} (${money(amount)})`)}.`); cards.push({ type: "rows", title: "By Schedule C Line", rows: sorted.slice(0, 10).map(([line, amount]) => ({ name: business.lines.get(line), amount: -amount })) }); }
    if (waits) say(`${money(waits)} more has no line picked yet: ${few(open, 3, one => one.name)}. The Taxes page is where you pick them.`);
    if (mine) say(`${money(mine)} is marked as not a business expense.`);
    say(`Meals usually count half, and driving can go by miles instead, so what's really deductible can be less or more.`);
  }

  // Each whole month there is, side by side
  function best() {
    const months = read.fullMonths(12).map(one => ({ ...one, ...business.between(one.from, one.to) })).filter(one => one.revenue || one.expenses); if (!months.length) { say("There isn't a whole month of the business to compare yet."); return profit(); }
    const order = [...months].sort((a, b) => b.profit - a.profit), top = order[0], low = order[order.length - 1]; Object.assign(figures, { best: top.from, bestProfit: top.profit });
    say(`The best month was ${read.monthName(top.from)}: the business ${result(top.profit)}.`); if (low !== top) say(`The slowest was ${read.monthName(low.from)}, when it ${result(low.profit)}.`);
    const usually = cents(sum(months, one => one.profit) / months.length); if (months.length > 2) say(`Over ${plural(months.length, "month")} it ${result(usually)} a month on average.`);
    cards.push({ type: "rows", title: "Profit By Month", rows: months.map(one => ({ name: read.monthName(one.from), amount: one.profit })) });
  }

  // Business Mode off: what side work brought in, by its titles
  function off() {
    const all = read.entries(span.from, read.earlier(span.to, today)).filter(one => one.amount && one.type !== "transfer" && !time.leaves(one.date)), mine = parts.things.length ? all.filter(one => parts.things.some(thing => thing.test(one))) : all.filter(one => one.amount > 0 && SIDE.test(one.title));
    const came = mine.filter(one => one.amount > 0), went = mine.filter(one => one.amount < 0), got = sum(came), spent = -sum(went) || 0, label = parts.things.length ? parts.label : "Side work";
    understood = parts.things.length || came.length ? `${label === "Side work" ? "Your side work" : label}, ${when}` : `A business in this budget, ${when}`;
    const part = { owners: "Contributions and distributions", assets: "A business's assets", deductible: "Expenses by Schedule C line" }[first], how = "The budget's owner can turn it on beside its name, on Budgets, Calendars & Spreadsheets."; if (part) say(`${part} are part of Business Mode, and it's off for this budget. ${how}`);
    if (came.length || went.length) {
      Object.assign(figures, { revenue: got, expenses: spent, profit: cents(got - spent) });
      say(got && spent ? `${label} brought in ${money(got)} and cost ${money(spent)} ${when}, so ${got >= spent ? `${money(got - spent)} was left` : `it cost ${money(spent - got)} more than it made`}.` : got ? `${label} brought in ${money(got)} ${when}.` : `${label} cost ${money(spent)} ${when}.`);
      const by = read.byTitle(mine); if (by.length > 1) say(`That's ${few(by, 4, one => `${one.name} (${money(one.amount)})`)}.`);
      cards.push({ type: "entries", title: label, entries: mine.slice(-12) });
    } else { const every = read.totals(all); say(`Nothing in this budget looks like a business's ${when}.`); if (every.got || every.spent) say(`Everything in it came to ${money(every.got)} in and ${money(every.spent)} out.`); }
    if (!part) say(`Business Mode is off for this budget, so it has no profit or expenses of its own. ${how}`);
    say("A business is easiest to follow in a budget by itself, with your own money in another one.");
  }

  function done() {
    const NEAR = { "": ["expenses", "revenue", "best", "deductible"], revenue: ["expenses", "best", "owners"], expenses: ["deductible", "revenue", "best"], owners: ["assets", "expenses", "revenue"], assets: ["owners", "deductible", "expenses"], deductible: ["expenses", "assets"], best: ["revenue", "expenses", "deductible"] };
    const ASKS = { deductible: "what is deductible so far for the business", owners: "what did the owners put in and take out of the business", assets: "what are the business's assets", best: "what was the business's best month", revenue: `what was the business revenue ${when}`, expenses: `what were the business expenses ${when}` };
    if (business.on) { for (const id of NEAR[first]) if (ASKS[id] !== said) offers.push({ says: SECTIONS.find(one => one.id === id).name, way: "Business/Business", section: id, asks: ASKS[id] }); } else offers.push({ says: "Mileage And Deductions", way: "Taxes/Mileage rate", asks: "what's the mileage rate" }, { says: "What Came In", way: "Home/Income", asks: `what came in ${when}` });
    return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures };
  }
  return done();
}
