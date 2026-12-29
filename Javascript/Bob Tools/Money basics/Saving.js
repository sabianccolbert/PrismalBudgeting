// Saving: how long until there's enough, how much to put away each time, what money grows to, what prices do over the years,
// how long money takes to double, and how big an emergency fund could be. The sums are the reference's (found.knows).
// (See Bob/Budget.js for what a tool is given and gives back.)

const TIMES = { day: 365, week: 52, month: 12, paycheck: 26, year: 1 }, EACH = { day: "day", week: "week", month: "month", paycheck: "paycheck", year: "year" };
// (What prices went up by a year, on average, over the last hundred or so in the US: about 3%)
const PRICES = 3;

export function run(details, { way, asked, read, found = {} }) {
  const said = asked.toLowerCase().replace(/\u2019/g, "'"), { today, money, day, monthName, list, plural, away, addMonths, addDays, daysBetween, dayOf, cents } = read, work = found.knows?.figures || {};
  const lines = [], cards = [], offers = [], figures = {};
  const say = (line) => { if (line && !lines.includes(line)) lines.push(line); };
  const offer = (says, to, asks) => { if (asks !== said && !offers.some(one => one.says === says)) offers.push({ says, way: to, asks }); };
  const rate = (percent) => `${+percent.toFixed(3)}%`, years = (many) => plural(Math.round(many * 10) / 10, "year"), tenth = (many) => Math.max(0.1, Math.round(many * 10) / 10); // (The years that are said are the ones worked with)
  let understood = "", ask = null;

  // ---- What each number in it is ----

  const each = details.every && details.every.unit !== "day" ? details.every : details.every || { unit: "month", every: 1 }, times = TIMES[each.unit] * (each.times || 1) / (each.every || 1);
  const often = each.times === 2 ? `twice a ${EACH[each.unit]}` : each.every > 1 ? `every ${each.every} ${EACH[each.unit]}s` : `a ${EACH[each.unit]}`;
  // ("12 paychecks", "50 months", or "26 deposits" when they don't go by one of those each)
  const lots = (many) => plural(many, each.unit === "paycheck" ? "paycheck" : each.every > 1 || each.times > 1 ? "deposit" : EACH[each.unit]);
  const it = { have: 0, put: null, rate: null, months: null }, sums = [], EVERY = /^(\/ |a |per |each |every |monthly|weekly|bi-?weekly)/, plain = !(details.order || []).some(one => EVERY.test(`${one.after} `));
  for (const { kind, value, unit, before, after } of details.order || []) {
    if (kind === "percent") it.rate ??= value;
    else if (kind === "length") it.months ??= value * { year: 12, month: 1, week: 7 / 30.44, day: 1 / 30.44 }[unit];
    else if (kind === "number" && value > 0 && value < 30 && !EVERY.test(`${after} `) && /\b(at|rate|apy|interest)( (of|is|rate))*$/.test(before)) it.rate ??= value;
    else if (!EVERY.test(`${after} `) && /\b(already( have| got| saved)?|have|got|with|starting( with| at)?|start with|there's)$/.test(before) && (/^(saved|now|already|in (it|there|my|savings)|so far|to start|put away|set aside|sitting)\b/.test(after) || /already|start/.test(before))) it.have += value;
    else if (value > 0 && (EVERY.test(`${after} `) || plain && !way.endsWith("Saving needed") && /\b(sav(e|ing)|put(ting)?( (away|in|aside))?|add(ing)?|deposit(ing)?|set(ting)? aside|stash(ing)?|sock(ing)? away)( another| about| just| only)?$/.test(before) && details.every)) it.put ??= value;
    else if (value > 0) sums.push(value);
  }
  let goal = sums.length ? Math.max(...sums) : null; if (sums.length === 2 && !it.have && /\b(have|got|saved|already)\b/.test(said) && Math.min(...sums) < goal) it.have = Math.min(...sums);
  if (goal === null && it.have && !way.endsWith("Emergency fund")) { goal = it.have; it.have = 0; }
  const till = details.dates.filter(one => !one.out && (one.to || one.from)).at(-1), by = till ? dayOf(till.to || till.from) : null, ahead = it.months === null && by && by > today ? by : null;
  // A goal of theirs, when the question names one or says "my goal"
  const goals = read.goals(), named = [...details.names.map(one => one.name), ...details.words].join(" ").replace(/\b(sav(e|ing|ings)|goals?|money|fund|enough|long|month(ly)?|week(ly)?|amount|target)\b/gi, " ").trim();
  const mine = named ? read.named(goals, named)[0] : /\b(my|our|the|that) (savings )?(goal|target)\b/.test(said) ? goals[0] : null;
  if (goal === null && mine) { goal = mine.goal.amount; it.have = Math.max(0, mine.balance); figures.goal = mine.name; }

  if (way.endsWith("Emergency fund")) fund(); else if (/\b(doubl(e|es|ed|ing)|rule of (72|seventy[- ]two))\b/.test(said)) double(); else if (way.endsWith("Inflation")) prices(); else if (way.endsWith("Growth")) grows(); else if (way.endsWith("Saving needed") && !(it.put && !ahead && !it.months)) needed(); else if (it.put === null && (ahead || it.months) && goal !== null) needed(); else until();

  // ---- How long, and how much each time ----

  function until() {
    if (goal === null || it.put === null) {
      understood = goal === null ? "How long saving takes" : `Saving ${money(goal)}`; ask = { says: goal === null ? "How much do you want to have, and how much can you save each time?" : `How much would you save each ${EACH[each.unit]}?` };
      if (goal !== null) { const left = Math.max(0, goal - it.have); if (it.have) say(`With ${money(it.have)} already there, ${money(left)} is left to save.`); say(`That's ${money(left / 12)} a month for a year, or ${money(left / 24)} a month for 2 years.`); figures.each = left / 12; }
      else if (it.put !== null) { say(`${money(it.put)} ${often} comes to ${money(it.put * times)} in a year.`); figures.year = it.put * times; }
      else say("Divide what's left to save by what you put away each time, and that's how many times it takes. Interest makes it a little sooner.");
      near(); return;
    }
    const one = work.until({ goal, start: it.have, deposit: it.put, rate: it.rate || 0, times }); understood = `Saving ${money(goal)}, with ${money(it.put)} ${often}${it.rate ? ` at ${rate(it.rate)}` : ""}${it.have ? ` and ${money(it.have)} to start` : ""}`; if (!one) { say("That never gets there. Try a bigger amount each time."); return; }
    figures.count = one.count; if (!one.count) { say(`${money(it.have)} is already enough.`); return; }
    const done = each.unit === "month" ? addMonths(today, one.count * (each.every || 1) / (each.times || 1)) : addDays(today, Math.round(one.count * 365.25 / times)); figures.done = done;
    say(`It takes ${lots(one.count)} of saving, so you'd have it around ${monthName(done)}, ${away(done)}.`);
    const half = work.until({ goal, start: it.have, deposit: it.put * 1.5, rate: it.rate || 0, times }); if (half && half.count < one.count) say(`Saving ${money(it.put * 1.5)} each time instead gets there in ${half.count}.`);
    if (!it.rate) { const some = work.until({ goal, start: it.have, deposit: it.put, rate: 4, times }); if (some && some.count < one.count) say(`At 4% interest it would take ${some.count}.`); } else say(`${money(one.total - it.have - it.put * one.count)} of it would be interest.`);
    if (ahead) { const there = done <= ahead; say(there ? `That's before ${day(ahead)}.` : `That's after ${day(ahead)}. To have it by then, it takes ${money(part(ahead).deposit)} ${often}.`); } near();
  }
  // What each deposit has to be by a day (or in so many months)
  function part(end) { let months = 0; while (addMonths(today, months + 1) <= end) months++; const count = Math.max(1, Math.floor((each.unit === "month" || each.unit === "year" ? months / 12 * times : daysBetween(today, end) / { day: 1, week: 7, paycheck: 14 }[each.unit] * (each.times || 1) / (each.every || 1)) + 0.001)); return { count, ...(work.deposit({ goal, start: it.have, rate: it.rate || 0, times, count }) || { deposit: 0 }) }; }
  function needed() {
    const end = (by && by > today ? by : null) || (it.months ? addMonths(today, Math.max(1, Math.round(it.months))) : mine?.goal.date ? dayOf(mine.goal.date) : null);
    if (goal === null) { understood = "How much to save each time"; ask = { says: "How much do you want to have, and by when?" }; say(`Take what's left to save, and divide it by how many ${each.unit === "paycheck" ? "paychecks" : `${EACH[each.unit]}s`} there are until then.`); say(`Every ${money(1000)} saved in a year is ${money(1000 / 12)} a month, or ${money(1000 / 52)} a week.`); near(); return; }
    if (!end || end <= today) {
      understood = `Saving ${money(goal)}${it.have ? `, with ${money(it.have)} to start` : ""}`; ask = { says: "By when?" }; const left = Math.max(0, goal - it.have), some = [6, 12, 24]; if (!left) { say(`${money(it.have)} is already enough.`); near(); return; } figures.each = some.map(count => left / count);
      say(`It depends on when: ${list(some.map(count => `${money(left / count)} a month for ${plural(count, "month")}`))}.`); near(); return;
    }
    const one = part(end); understood = `Saving ${money(goal)} by ${day(end)}${it.have ? `, with ${money(it.have)} to start` : ""}`; Object.assign(figures, { deposit: one.deposit, count: one.count });
    if (!one.deposit) { say(`${money(it.have)} is already enough.`); return; }
    say(`It takes ${money(one.deposit)} ${often}, for ${lots(one.count)}.`);
    const left = goal - it.have, days = daysBetween(today, end); say(`${it.have ? `${money(left)} is left to save` : `It's ${away(end)}`}, so that's about ${each.unit === "week" ? `${money(left / (days / 30.4375))} a month` : `${money(left / (days / 7))} a week`} too.`);
    if (it.rate) say(`At ${rate(it.rate)}, ${money(Math.max(0, goal - it.have - one.deposit * one.count))} of it would be interest.`); if (/\bpaychecks?|paydays?\b/.test(said) && each.unit !== "paycheck") { const some = read.paydays(addDays(today, 1), end).length; if (some) say(`There are ${plural(some, "payday")} until then, so it's ${money(left / some)} from each.`); }
    offer("Ways To Get There", "Bob/Goal strategies", "ways to reach my goal sooner"); near();
  }
  function near() { offer("My Goals", "Bob/Goals", "how are my goals doing"); offer("What It Grows To", "Money basics/Growth", `what does ${Math.round(goal || 1000)} grow to at 4% in 5 years`); if (goal) offer("How Long It Takes", "Money basics/Saving time", `how long to save ${Math.round(goal)} at ${Math.max(5, Math.round(goal / 12 / 5) * 5)} a month`); }

  // ---- What it grows to ----

  function grows() {
    const start = it.put !== null && goal !== null ? goal : goal ?? (it.put === null ? 1000 : 0), at = it.rate ?? 4, end = tenth(ahead ? daysBetween(today, ahead) / 365.25 : it.months ? it.months / 12 : 5), one = it.put !== null ? work.saved({ start, deposit: it.put, rate: at, times, count: Math.max(1, Math.round(end * times)) }) : work.growth({ amount: start, rate: at, years: end });
    understood = `${start || it.put === null ? money(start) : ""}${start && it.put !== null ? " and " : ""}${it.put !== null ? `${money(it.put)} ${often}` : ""} at ${rate(at)} for ${years(end)}`; if (!one) { say("I couldn't work that out. Say how much, the rate, and how long, like \"1,000 at 5% for 10 years\"."); return; }
    Object.assign(figures, { total: one.total, interest: one.interest }); say(`It would grow to ${money(one.total)}, and ${money(one.interest)} of that is interest.`);
    if (it.put !== null) say(`You'd have put in ${money(one.put)} yourself.`); else { const twice = work.growth({ amount: start, rate: at, years: end * 2 }); say(`Left alone for ${years(end * 2)} instead, it'd be ${money(twice.total)}.`); }
    const guessed = [goal === null && it.put === null && "the amount", it.rate === null && "the rate", !ahead && !it.months && "how long"].filter(Boolean); if (guessed.length) { ask = { says: `${guessed.length === 3 ? "How much, at what rate, and for how long?" : guessed.includes("the rate") ? "What rate does it earn?" : guessed.includes("how long") ? "For how long?" : "How much is it?"}` }; say(`(You didn't say ${list(guessed, "or")}, so ${guessed.length > 1 ? "those are examples" : "that's an example"}.)`); }
    if (at > 0) say(`At ${rate(at)}, money doubles in about ${years(72 / at)}.`); if (at >= 7 || /\b(invest\w*|stocks?|market|fund)\b/.test(said)) say("Investments go up and down, so a rate for one is only a guess.");
    if (it.put === null) cards.push({ type: "rows", title: `${money(start)} At ${rate(at)}`, rows: [1, 2, 5, 10, 20, 30].map(count => { const then = work.growth({ amount: start, rate: at, years: count }); return { name: plural(count, "year"), amount: cents(then.total), note: `${money(then.interest)} interest` }; }) });
    offer("With Something Added", "Money basics/Growth", `what does ${Math.round(start || 1000)} plus 100 a month grow to at ${rate(at)} in ${Math.max(1, Math.round(end))} years`); offer("What Prices Do", "Money basics/Inflation", `what will ${Math.round(start || 1000)} be worth in ${Math.max(1, Math.round(end))} years with inflation`); offer("My Accounts", "Equity/Equity", "show me all my accounts");
  }
  function double() {
    const at = it.rate ?? 6, exact = Math.log(2) / Math.log1p(at / 100); understood = `How long money takes to double${it.rate === null ? "" : ` at ${rate(at)}`}`; if (!(at > 0)) { say("With no interest, it never does."); return; } figures.years = 72 / at;
    say(`At ${rate(at)}, about ${years(72 / at)}: divide 72 by the rate.`); say(`Worked out in full, it's ${years(exact)}.`); const other = at === 4 ? 8 : 4; say(`At ${rate(other)}, it's about ${years(72 / other)}.`); offer("What It Grows To", "Money basics/Growth", `what does 1000 grow to at ${rate(at)} in 10 years`);
  }

  // ---- What prices do ----

  function prices() {
    const amount = goal ?? it.put ?? 100, at = it.rate ?? PRICES, end = tenth(ahead ? Math.max(1, daysBetween(today, ahead) / 365.25) : it.months ? it.months / 12 : 10), by = (1 + at / 100) ** end; understood = `Prices going up ${rate(at)} a year, for ${years(end)}`; Object.assign(figures, { cost: amount * by, worth: amount / by });
    say(`What costs ${money(amount)} now would cost about ${money(amount * by)} in ${years(end)}.`); say(`And ${money(amount)} kept as it is would buy what ${money(amount / by)} buys today.`); if (it.rate === null) say(`That's at ${rate(PRICES)} a year, about what US prices have averaged over the long run. Any one year, or one thing, can be far from it.`);
    if (goal === null) say(`(You didn't say an amount, so ${money(100)} is only an example.)`); say(`To keep up, savings have to earn ${rate(at)} after tax.`); offer("What It Grows To", "Money basics/Growth", `what does ${Math.round(amount)} grow to at 4% in ${Math.max(1, Math.round(end))} years`); offer("My Usual Spending", "Home/Usual spending", "what do i usually spend a month");
  }

  // ---- An emergency fund ----

  function fund() {
    // What the last whole months cost, and of that what has to be spent: Needs, when wavelengths are used, or everything
    const whole = read.fullMonths(6), spent = whole.map(month => read.entries(month.from, month.to)), needs = read.waves().find(one => /need/i.test(one.name)), costs = (some) => -read.sum(some.filter(one => one.type !== "transfer" && one.amount < 0)) || 0;
    const all = spent.length ? cents(spent.reduce((sum, some) => sum + costs(some), 0) / spent.length) : 0, must = needs && spent.length ? cents(spent.reduce((sum, some) => sum + costs(some.filter(one => one.wave === needs.id)), 0) / spent.length) : 0, month = (goal && /\b(expenses|bills|costs|spend|needs)\b/.test(said) ? goal : 0) || must || all;
    understood = "An emergency fund"; figures.month = month;
    if (!month) { say("A common size is 3 to 6 months of what you have to spend, like rent, food, and bills. One month, or even a few hundred dollars, is a good start."); say("Once this budget has a whole month of costs in it, I can say what that comes to."); offer("What To Save Each Month", "Money basics/Saving needed", "how much a month to save 1000 in a year"); return; }
    say(`A common size is 3 to 6 months of what you have to spend. For you that's ${money(month * 3)} to ${money(month * 6)}.`); Object.assign(figures, { three: month * 3, six: month * 6 });
    say(month === goal ? `That's from ${money(month)} a month.` : month === must ? `That's from ${money(month)} a month of ${needs.name}, over your last ${plural(whole.length, "whole month")}.` : `That's from ${money(month)} a month, everything you've spent on average over your last ${plural(whole.length, "whole month")}. What you'd have to spend is likely less.`);
    say(`One month (${money(month)}) is a good first step, and more suits pay that changes a lot.`);
    const fund2 = goals.find(one => /emergency|rainy|safety|cushion/i.test(one.name)), saved = read.equity().filter(one => one.today > 0 && /saving|emergency|rainy|reserve/i.test(one.name)), has = fund2 ? Math.max(0, fund2.balance) : read.sum(saved, one => one.today);
    if (has > 0) { figures.has = has; say(`${fund2 ? `Your goal ${fund2.name}` : list(saved.map(one => one.name))} has ${money(has)}, which is ${Math.round(has / month * 10) / 10} months of that.`); }
    if (it.put !== null) { const left = Math.max(0, month * 3 - has), count = Math.ceil(cents(left) / it.put); if (left) say(`With ${money(it.put)} ${often}, 3 months of it takes ${lots(count)} of saving.`); } else { const left = Math.max(0, month * 3 - has); if (left > 0) say(`Saving ${money(left / 24)} a month would get you to 3 months of it in 2 years.`); }
    if (fund2) offer("My Goals", "Bob/Goals", "how are my goals doing"); offer("Ways To Save More", "Bob/Goal strategies", "ways to save more each month"); offer("What To Save Each Month", "Money basics/Saving needed", `how much a month to save ${Math.round(month * 3)} in 2 years`);
  }

  return { understood, text: lines.slice(0, 6), cards: cards.slice(0, 3), offers: offers.slice(0, 4), figures, ...(ask ? { ask } : {}) };
}
